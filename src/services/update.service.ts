import Constants from 'expo-constants';
import {
  AppSettingsService,
  type UpdateCheckSnapshot,
} from '@/services/app-settings.service';
import { nowISO } from '@/utils/date';

export const GITHUB_REPO_OWNER = 'mr-reinaldo';
export const GITHUB_REPO_NAME = 'micro-erp';
export const URL_RELEASES_OFICIAL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
const URL_API_LATEST_RELEASE = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
const PREFIXO_RELEASE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/`;
const PREFIXO_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/download/`;

const INTERVALO_CHECK_24H_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8_000;

export type UpdateCheckResult = UpdateCheckSnapshot;

interface GithubReleaseAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

interface GithubLatestReleaseResponse {
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  published_at?: unknown;
  html_url?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

function parseSemverParts(versao: string): [number, number, number] {
  const limpa = versao.trim().replace(/^v/i, '').split('-')[0];
  const partes = limpa.split('.').map((p) => {
    const n = Number.parseInt(p.replace(/\D/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  });
  return [partes[0] ?? 0, partes[1] ?? 0, partes[2] ?? 0];
}

/**
 * Compara duas versões semânticas (aceita prefixo 'v', ex: 'v1.2.0' > '1.1.0').
 * Retorna 1 se remota > local, -1 se remota < local e 0 se equivalentes.
 */
export function compararVersoesSemver(remota: string, local: string): number {
  const a = parseSemverParts(remota);
  const b = parseSemverParts(local);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return 1;
    if (a[i] < b[i]) return -1;
  }
  return 0;
}

/**
 * Retorna a versão instalada configurada no manifesto do aplicativo.
 */
export function obterVersaoInstalada(): string {
  return Constants.expoConfig?.version || '1.1.0';
}

function validarUrlOficial(url: unknown, prefixo: string): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return trimmed.startsWith(prefixo) ? trimmed : null;
}

export const UpdateService = {
  /**
   * Consulta apenas a página pública da última versão oficial no GitHub Releases.
   * Zero envio de dados pessoais, identificadores de aparelho ou métricas.
   */
  async verificarAtualizacaoRemota(opcoes?: {
    fetchImpl?: typeof fetch;
    versaoLocal?: string;
    persistir?: boolean;
  }): Promise<UpdateCheckResult> {
    const fetchFn = opcoes?.fetchImpl ?? fetch;
    const versaoInstalada = opcoes?.versaoLocal ?? obterVersaoInstalada();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetchFn(URL_API_LATEST_RELEASE, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error(`Não foi possível consultar atualizações agora (código ${response.status}).`);
    }

    const data = (await response.json()) as GithubLatestReleaseResponse;
    if (!data || typeof data !== 'object' || typeof data.tag_name !== 'string') {
      throw new Error('Resposta inválida do serviço de versões.');
    }

    const urlRelease = validarUrlOficial(data.html_url, PREFIXO_RELEASE_URL);
    if (!urlRelease) {
      throw new Error('Endereço da versão rejeitado por não pertencer ao repositório oficial.');
    }

    const assets = Array.isArray(data.assets) ? (data.assets as GithubReleaseAsset[]) : [];
    const apkAssets = assets.filter(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.apk') &&
        Boolean(validarUrlOficial(a.browser_download_url, PREFIXO_DOWNLOAD_URL)),
    );

    const apkPreferido =
      apkAssets.find((a) => String(a.name).toLowerCase().includes('arm64')) ?? apkAssets[0] ?? null;

    const urlDownloadApk = apkPreferido
      ? validarUrlOficial(apkPreferido.browser_download_url, PREFIXO_DOWNLOAD_URL)
      : null;

    const tamanhoApkBytes =
      apkPreferido && typeof apkPreferido.size === 'number' && Number.isFinite(apkPreferido.size)
        ? apkPreferido.size
        : null;

    const versaoMaisRecente = data.tag_name.trim().replace(/^v/i, '');
    const isStable = !Boolean(data.draft) && !Boolean(data.prerelease);
    const atualizacaoDisponivel =
      isStable && compararVersoesSemver(versaoMaisRecente, versaoInstalada) > 0;

    const resultado: UpdateCheckResult = {
      versaoInstalada,
      versaoMaisRecente,
      atualizacaoDisponivel,
      tituloRelease:
        typeof data.name === 'string' && data.name.trim()
          ? data.name.trim()
          : `Versão ${versaoMaisRecente}`,
      notasRelease:
        typeof data.body === 'string' && data.body.trim()
          ? data.body.trim().slice(0, 2000)
          : 'Melhorias de desempenho, segurança e estabilidade.',
      publicadoEm: typeof data.published_at === 'string' ? data.published_at : null,
      urlRelease,
      urlDownloadApk,
      tamanhoApkBytes,
      verificadoEm: nowISO(),
    };

    if (opcoes?.persistir !== false) {
      const prefs = await AppSettingsService.getUpdatePreferences();
      await AppSettingsService.setUpdatePreferences({
        ...prefs,
        ultimoCheckEm: resultado.verificadoEm,
        ultimoResultado: resultado,
      });
    }

    return resultado;
  },

  /**
   * Verifica silenciosamente uma vez a cada 24h quando o usuário mantém a opção ativa.
   * Nunca lança erro nem interrompe o uso offline.
   */
  async verificarSilenciosamente24h(): Promise<UpdateCheckResult | null> {
    try {
      const prefs = await AppSettingsService.getUpdatePreferences();
      if (!prefs.verificarAutomaticamente) {
        return prefs.ultimoResultado;
      }

      if (prefs.ultimoCheckEm) {
        const elapsed = Date.now() - new Date(prefs.ultimoCheckEm).getTime();
        if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < INTERVALO_CHECK_24H_MS) {
          return prefs.ultimoResultado;
        }
      }

      return await this.verificarAtualizacaoRemota();
    } catch {
      const prefs = await AppSettingsService.getUpdatePreferences().catch(() => null);
      return prefs?.ultimoResultado ?? null;
    }
  },
};
