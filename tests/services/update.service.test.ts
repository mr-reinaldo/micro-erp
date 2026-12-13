import { beforeEach, describe, expect, it, mock } from 'bun:test';

const secureStoreMemory = new Map<string, string>();

mock.module('expo-constants', () => ({
  default: {
    expoConfig: {
      version: '1.0.0',
    },
  },
}));

mock.module('expo-secure-store', () => ({
  getItemAsync: async (key: string) => secureStoreMemory.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    secureStoreMemory.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    secureStoreMemory.delete(key);
  },
}));

const { compararVersoesSemver, UpdateService } = await import('@/services/update.service');
const { AppSettingsService } = await import('@/services/app-settings.service');

describe('Service: UpdateService (Atualizações via GitHub Releases)', () => {
  beforeEach(() => {
    secureStoreMemory.clear();
  });

  it('deve comparar versões semânticas com e sem prefixo v', () => {
    expect(compararVersoesSemver('v1.1.0', '1.0.0')).toBe(1);
    expect(compararVersoesSemver('1.0.10', '1.0.9')).toBe(1);
    expect(compararVersoesSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compararVersoesSemver('1.0.0', 'v1.1.0')).toBe(-1);
  });

  it('deve detectar atualização disponível, priorizar APK arm64 e persistir resultado', async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          name: 'Micro ERP v1.2.0',
          body: '- Melhorias no PDV e Pix.',
          published_at: '2026-12-20T12:00:00Z',
          html_url: 'https://github.com/mr-reinaldo/micro-erp/releases/tag/v1.2.0',
          draft: false,
          prerelease: false,
          assets: [
            {
              name: 'micro-erp-v1.2.0-playstore.aab',
              browser_download_url:
                'https://github.com/mr-reinaldo/micro-erp/releases/download/v1.2.0/micro-erp-v1.2.0-playstore.aab',
              size: 59000000,
            },
            {
              name: 'micro-erp-v1.2.0-arm64-v8a.apk',
              browser_download_url:
                'https://github.com/mr-reinaldo/micro-erp/releases/download/v1.2.0/micro-erp-v1.2.0-arm64-v8a.apk',
              size: 50300000,
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const res = await UpdateService.verificarAtualizacaoRemota({
      fetchImpl: fakeFetch,
      versaoLocal: '1.1.0',
    });

    expect(res.atualizacaoDisponivel).toBe(true);
    expect(res.versaoMaisRecente).toBe('1.2.0');
    expect(res.urlDownloadApk).toContain('arm64-v8a.apk');
    expect(res.tamanhoApkBytes).toBe(50300000);

    const prefs = await AppSettingsService.getUpdatePreferences();
    expect(prefs.ultimoResultado?.versaoMaisRecente).toBe('1.2.0');
  });

  it('deve rejeitar resposta cuja URL não pertença ao repositório oficial', async () => {
    const maliciousFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v9.9.9',
          html_url: 'https://evil.example.com/fake-release',
          assets: [],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    await expect(
      UpdateService.verificarAtualizacaoRemota({
        fetchImpl: maliciousFetch,
        versaoLocal: '1.1.0',
      }),
    ).rejects.toThrow(/repositório oficial/i);
  });
});
