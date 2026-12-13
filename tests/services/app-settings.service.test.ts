import { beforeEach, describe, expect, it, mock } from 'bun:test';

const secureStoreMemory = new Map<string, string>();

mock.module('expo-secure-store', () => ({
  getItemAsync: async (key: string) => secureStoreMemory.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    secureStoreMemory.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    secureStoreMemory.delete(key);
  },
}));

const { AppSettingsService, TERMOS_USO_VERSAO_ATUAL } = await import(
  '@/services/app-settings.service'
);

describe('Service: AppSettingsService (Aceite Expresso dos Termos)', () => {
  beforeEach(() => {
    secureStoreMemory.clear();
  });

  it('deve exigir aceite expresso dos termos vigentes antes de considerar onboarding concluído', async () => {
    expect(await AppSettingsService.isOnboardingCompleted()).toBe(false);

    await AppSettingsService.setOnboardingCompleted(true);
    expect(await AppSettingsService.isPresentationSeen()).toBe(true);
    expect(await AppSettingsService.hasAcceptedCurrentTerms()).toBe(false);
    expect(await AppSettingsService.isOnboardingCompleted()).toBe(false);
  });

  it('deve rejeitar aceite gravado para versão antiga dos termos', async () => {
    await AppSettingsService.setOnboardingCompleted(true);
    await AppSettingsService.setTermosAceite({
      aceito: true,
      versao: '0.9.0',
      aceitoEm: '2026-01-01T10:00:00.000Z',
    });

    expect(await AppSettingsService.hasAcceptedCurrentTerms()).toBe(false);
    expect(await AppSettingsService.isOnboardingCompleted()).toBe(false);
  });

  it('deve liberar acesso quando apresentação e aceite da versão atual estão registrados', async () => {
    const timestamp = '2026-12-13T12:30:00.000Z';
    await AppSettingsService.setOnboardingCompleted(true);
    await AppSettingsService.setTermosAceite({
      aceito: true,
      versao: TERMOS_USO_VERSAO_ATUAL,
      aceitoEm: timestamp,
    });

    const registro = await AppSettingsService.getTermosAceite();
    expect(registro).toEqual({
      aceito: true,
      versao: TERMOS_USO_VERSAO_ATUAL,
      aceitoEm: timestamp,
    });
    expect(await AppSettingsService.hasAcceptedCurrentTerms()).toBe(true);
    expect(await AppSettingsService.isOnboardingCompleted()).toBe(true);
  });
});
