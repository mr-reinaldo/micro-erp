import Constants from 'expo-constants';
import {
  AppSettingsService,
  type UpdateCheckSnapshot,
  type VersaoReleaseResumo,
} from '@/services/app-settings.service';
import { nowISO } from '@/utils/date';

export const GITHUB_REPO_OWNER = 'mr-reinaldo';
export const GITHUB_REPO_NAME = 'micro-erp';
export const URL_RELEASES_OFICIAL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
const URL_API_RELEASES_LIST = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases?per_page=10`;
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

interface GithubReleaseItemResponse {
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  published_at?: unknown;
  html_url?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

const NOTAS_PADRAO_POR_VERSAO: Record<string, string[]> = {
  '1.2.0': [
    'Nova central de Alertas e Lembretes para contas, fiado, estoque acabando, ordens de serviço e obrigações do MEI.',
    'Tela de Atualizações mais limpa, detalhando exatamente o que mudou em cada versão.',
    'Página oficial do aplicativo renovada com ícones originais e demonstração das telas.',
  ],
  '1.1.2': [
    'Correção visual das telas iniciais de boas-vindas e configuração em celulares de tela estreita.',
    'Navegação fluida deslizando entre os 4 passos iniciais com botão Voltar integrado.',
  ],
  '1.1.1': [
    'Simplificação da tela de apoio voluntário via Pix, mantendo apenas QR Code e código Copia e Cola.',
  ],
  '1.1.0': [
    'Verificador de atualizações oficiais direto pelo aplicativo sem enviar dados do seu negócio.',
    'Opção voluntária de apoio via Pix com QR Code gerado offline e melhorias no bloqueio do app.',
  ],
  '1.0.0': [
    'Versão inicial completa com Vendas, Estoque, Caixa, Contas a Pagar, Fiado, Ordens de Serviço e Declaração do MEI.',
  ],
};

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
  return Constants.expoConfig?.version || '1.1.2';
}

function validarUrlOficial(url: unknown, prefixo: string): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return trimmed.startsWith(prefixo) ? trimmed : null;
}

/**
 * Limpa marcações Markdown, URLs técnicas de diff/commit, hashes, menções de GitHub
 * e prefixos técnicos de commit, retornando apenas frases limpas para o usuário final.
 */
export function higienizarNotasRelease(
  textoBruto: unknown,
  versaoLimpa?: string,
): string[] {
  if (typeof textoBruto === 'string' && textoBruto.trim().length > 0) {
    const semComentarios = textoBruto.replace(/<!--[\s\S]*?-->/g, '');
    const linhas = semComentarios.split(/\r?\n/);
    const itensLimpos: string[] = [];
    const vistos = new Set<string>();

    for (const bruta of linhas) {
      let linha = bruta.trim();
      if (!linha) continue;

      // Ignora separadores, cabeçalhos Markdown e blocos de código
      if (/^([-*_]{3,}|```.*)$/.test(linha)) continue;
      if (/^#{1,6}\s+/.test(linha)) continue;

      // Ignora linhas automáticas técnicas do GitHub (Full Changelog, SHA256, commits/PRs puros)
      if (/full\s*changelog/i.test(linha)) continue;
      if (/^what'?s\s+changed$/i.test(linha)) continue;
      if (/^new\s+contributors$/i.test(linha)) continue;
      if (/sha256sums|sha256:/i.test(linha)) continue;
      if (/^[a-f0-9]{40,64}\s+/i.test(linha)) continue;
      if (/^https?:\/\/\S+$/i.test(linha)) continue;

      // Remove marcadores de lista e formatações Markdown
      linha = linha
        .replace(/^[-*•+]\s+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
        .replace(/\s+by\s+@[a-zA-Z0-9_-]+(\s+in\s+(#\d+|https?:\/\/\S+))?/gi, '')
        .replace(/\s+in\s+https?:\/\/github\.com\/\S+/gi, '')
        .replace(/\s*\([a-f0-9]{7,40}\)\s*$/i, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/^(feat|fix|chore|docs|refactor|perf|test|ci|build|style)(\([^)]+\))?!?:\s*/i, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();

      // Remove pontuação órfã deixada após remoção de URLs
      linha = linha.replace(/^[:\-–—\s]+|[:\-–—\s]+$/g, '').trim();

      if (linha.length < 6) continue;

      // Garante inicial maiúscula
      linha = linha.charAt(0).toUpperCase() + linha.slice(1);

      const chave = linha.toLowerCase();
      if (!vistos.has(chave)) {
        vistos.add(chave);
        itensLimpos.push(linha);
      }
    }

    if (itensLimpos.length > 0) {
      return itensLimpos.slice(0, 8);
    }
  }

  if (versaoLimpa && NOTAS_PADRAO_POR_VERSAO[versaoLimpa]) {
    return NOTAS_PADRAO_POR_VERSAO[versaoLimpa];
  }

  return ['Melhorias gerais de estabilidade, desempenho e segurança.'];
}

function extrairApkPrincipal(assetsRaw: unknown): {
  urlDownloadApk: string | null;
  tamanhoApkBytes: number | null;
} {
  const assets = Array.isArray(assetsRaw) ? (assetsRaw as GithubReleaseAsset[]) : [];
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

  return { urlDownloadApk, tamanhoApkBytes };
}

export const UpdateService = {
  /**
   * Consulta as versões públicas oficiais no GitHub Releases, higienizando as notas de cada versão.
   * Zero envio de dados pessoais, identificadores de aparelho ou métricas.
   */
  async verificarAtualizacaoRemota(opcoes?: {
    fetchImpl?: typeof fetch;
    versaoLocal?: string;
    persistir?: boolean;
  }): Promise<UpdateCheckResult> {
    const fetchFn = opcoes?.fetchImpl ?? fetch;
    const versaoInstalada = (opcoes?.versaoLocal ?? obterVersaoInstalada()).replace(/^v/i, '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetchFn(URL_API_RELEASES_LIST, {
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

    const rawPayload = (await response.json()) as unknown;
    const listaBruta: GithubReleaseItemResponse[] = Array.isArray(rawPayload)
      ? (rawPayload as GithubReleaseItemResponse[])
      : rawPayload && typeof rawPayload === 'object'
      ? [rawPayload as GithubReleaseItemResponse]
      : [];

    if (listaBruta.length === 0) {
      throw new Error('Nenhuma versão oficial publicada foi encontrada.');
    }

    // Valida URLs de todas as releases retornadas antes de processar
    const estaveis: {
      item: GithubReleaseItemResponse;
      versao: string;
      urlRelease: string;
    }[] = [];

    for (const item of listaBruta) {
      if (!item || typeof item !== 'object' || typeof item.tag_name !== 'string') {
        continue;
      }
      const urlRelease = validarUrlOficial(item.html_url, PREFIXO_RELEASE_URL);
      if (!urlRelease) {
        throw new Error('Endereço da versão rejeitado por não pertencer ao repositório oficial.');
      }
      if (Boolean(item.draft) || Boolean(item.prerelease)) {
        continue;
      }
      const versao = item.tag_name.trim().replace(/^v/i, '');
      if (!versao) continue;
      estaveis.push({ item, versao, urlRelease });
    }

    if (estaveis.length === 0) {
      throw new Error('Resposta inválida do serviço de versões.');
    }

    estaveis.sort((a, b) => compararVersoesSemver(b.versao, a.versao));

    const principal = estaveis[0];
    const { urlDownloadApk, tamanhoApkBytes } = extrairApkPrincipal(principal.item.assets);
    const atualizacaoDisponivel = compararVersoesSemver(principal.versao, versaoInstalada) > 0;

    const historicoVersoes: VersaoReleaseResumo[] = estaveis.slice(0, 6).map((entry) => {
      const ehNova = compararVersoesSemver(entry.versao, versaoInstalada) > 0;
      const mudancas = higienizarNotasRelease(entry.item.body, entry.versao);
      return {
        versao: entry.versao,
        titulo: `Versão ${entry.versao}`,
        publicadoEm:
          typeof entry.item.published_at === 'string' ? entry.item.published_at : null,
        mudancas,
        ehNova,
      };
    });

    const mudancasPrincipal = historicoVersoes[0]?.mudancas ?? higienizarNotasRelease(principal.item.body, principal.versao);

    const resultado: UpdateCheckResult = {
      versaoInstalada,
      versaoMaisRecente: principal.versao,
      atualizacaoDisponivel,
      tituloRelease: `Versão ${principal.versao}`,
      notasRelease: mudancasPrincipal.map((m) => `• ${m}`).join('\n'),
      historicoVersoes,
      publicadoEm:
        typeof principal.item.published_at === 'string' ? principal.item.published_at : null,
      urlRelease: principal.urlRelease,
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
