import * as SecureStore from 'expo-secure-store';

export const TERMOS_USO_VERSAO_ATUAL = '1.0.0';

const KEY_ONBOARDING_COMPLETED = 'micro_erp_onboarding_completed';
const KEY_TERMOS_ACEITE = 'micro_erp_termos_aceite';
const KEY_AUTH_USER = 'micro_erp_auth_user';
const KEY_SECURITY_PREFS = 'micro_erp_security_prefs';
const KEY_THEME_PREF = 'micro_erp_theme_pref';
const KEY_UPDATE_PREFS = 'micro_erp_update_prefs';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface TermosAceiteRegistro {
  aceito: boolean;
  versao: string;
  aceitoEm: string;
}

export interface AuthUserProfile {
  id: string;
  nome: string;
  nomeFantasia?: string;
  documentoLoja?: string;
  telefoneLoja?: string;
  email: string;
  fotoUrl?: string | null;
  provedor: 'GOOGLE' | 'LOCAL';
  criadoEm: string;
}

export interface SecurityPreferences {
  /** Exige biometria ou PIN do aparelho ao abrir o app ou voltar do segundo plano */
  biometriaAtiva: boolean;
  /** Ativa FLAG_SECURE / bloqueio de captura e ocultação na gaveta de apps recentes */
  protegerCapturaTela: boolean;
}

export interface UpdateCheckSnapshot {
  versaoInstalada: string;
  versaoMaisRecente: string;
  atualizacaoDisponivel: boolean;
  tituloRelease: string;
  notasRelease: string;
  publicadoEm: string | null;
  urlRelease: string;
  urlDownloadApk: string | null;
  tamanhoApkBytes: number | null;
  verificadoEm: string;
}

export interface UpdatePreferences {
  verificarAutomaticamente: boolean;
  ultimoCheckEm: string | null;
  ultimoResultado: UpdateCheckSnapshot | null;
}

const DEFAULT_UPDATE_PREFS: UpdatePreferences = {
  verificarAutomaticamente: true,
  ultimoCheckEm: null,
  ultimoResultado: null,
};

const DEFAULT_SECURITY_PREFS: SecurityPreferences = {
  biometriaAtiva: false,
  protegerCapturaTela: false,
};

type SecurityListener = (prefs: SecurityPreferences) => void;
const securityListeners = new Set<SecurityListener>();

type ThemeListener = (mode: ThemePreference) => void;
const themeListeners = new Set<ThemeListener>();

/**
 * Serviço de preferências seguras do aplicativo via Android Keystore / iOS Keychain
 */
export const AppSettingsService = {
  async isPresentationSeen(): Promise<boolean> {
    try {
      const val = await SecureStore.getItemAsync(KEY_ONBOARDING_COMPLETED);
      return val === 'true';
    } catch {
      return false;
    }
  },

  async getTermosAceite(): Promise<TermosAceiteRegistro | null> {
    try {
      const raw = await SecureStore.getItemAsync(KEY_TERMOS_ACEITE);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<TermosAceiteRegistro>;
      if (
        typeof parsed.aceito !== 'boolean' ||
        typeof parsed.versao !== 'string' ||
        typeof parsed.aceitoEm !== 'string'
      ) {
        return null;
      }
      return {
        aceito: parsed.aceito,
        versao: parsed.versao,
        aceitoEm: parsed.aceitoEm,
      };
    } catch {
      return null;
    }
  },

  async setTermosAceite(registro: TermosAceiteRegistro | null): Promise<void> {
    try {
      if (registro) {
        await SecureStore.setItemAsync(KEY_TERMOS_ACEITE, JSON.stringify(registro));
      } else {
        await SecureStore.deleteItemAsync(KEY_TERMOS_ACEITE);
      }
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir termos_aceite:', err);
    }
  },

  async hasAcceptedCurrentTerms(): Promise<boolean> {
    const registro = await this.getTermosAceite();
    return Boolean(registro?.aceito && registro.versao === TERMOS_USO_VERSAO_ATUAL);
  },

  async isOnboardingCompleted(): Promise<boolean> {
    try {
      const [apresentacaoVista, termosAceitos] = await Promise.all([
        this.isPresentationSeen(),
        this.hasAcceptedCurrentTerms(),
      ]);
      return apresentacaoVista && termosAceitos;
    } catch {
      return false;
    }
  },

  async setOnboardingCompleted(completed = true): Promise<void> {
    try {
      await SecureStore.setItemAsync(KEY_ONBOARDING_COMPLETED, completed ? 'true' : 'false');
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir onboarding_completed:', err);
    }
  },

  async getAuthUser(): Promise<AuthUserProfile | null> {
    try {
      const raw = await SecureStore.getItemAsync(KEY_AUTH_USER);
      if (!raw) return null;
      return JSON.parse(raw) as AuthUserProfile;
    } catch {
      return null;
    }
  },

  async setAuthUser(user: AuthUserProfile | null): Promise<void> {
    try {
      if (user) {
        await SecureStore.setItemAsync(KEY_AUTH_USER, JSON.stringify(user));
      } else {
        await SecureStore.deleteItemAsync(KEY_AUTH_USER);
      }
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir auth_user:', err);
    }
  },

  async getSecurityPrefs(): Promise<SecurityPreferences> {
    try {
      const raw = await SecureStore.getItemAsync(KEY_SECURITY_PREFS);
      if (!raw) return DEFAULT_SECURITY_PREFS;
      const parsed = JSON.parse(raw) as Partial<SecurityPreferences>;
      return {
        biometriaAtiva: Boolean(parsed.biometriaAtiva),
        protegerCapturaTela: Boolean(parsed.protegerCapturaTela),
      };
    } catch {
      return DEFAULT_SECURITY_PREFS;
    }
  },

  async setSecurityPrefs(prefs: SecurityPreferences): Promise<void> {
    try {
      await SecureStore.setItemAsync(KEY_SECURITY_PREFS, JSON.stringify(prefs));
      securityListeners.forEach((fn) => fn(prefs));
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir security_prefs:', err);
    }
  },

  subscribeSecurityPrefs(listener: SecurityListener): () => void {
    securityListeners.add(listener);
    return () => {
      securityListeners.delete(listener);
    };
  },

  async getThemePreference(): Promise<ThemePreference> {
    try {
      const val = await SecureStore.getItemAsync(KEY_THEME_PREF);
      if (val === 'light' || val === 'dark' || val === 'system') {
        return val;
      }
      return 'system';
    } catch {
      return 'system';
    }
  },

  async setThemePreference(mode: ThemePreference): Promise<void> {
    try {
      await SecureStore.setItemAsync(KEY_THEME_PREF, mode);
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir theme_pref:', err);
    }
    themeListeners.forEach((fn) => fn(mode));
  },

  subscribeThemePreference(listener: ThemeListener): () => void {
    themeListeners.add(listener);
    return () => {
      themeListeners.delete(listener);
    };
  },

  async getUpdatePreferences(): Promise<UpdatePreferences> {
    try {
      const raw = await SecureStore.getItemAsync(KEY_UPDATE_PREFS);
      if (!raw) return DEFAULT_UPDATE_PREFS;
      const parsed = JSON.parse(raw) as Partial<UpdatePreferences>;
      return {
        verificarAutomaticamente:
          typeof parsed.verificarAutomaticamente === 'boolean'
            ? parsed.verificarAutomaticamente
            : true,
        ultimoCheckEm: typeof parsed.ultimoCheckEm === 'string' ? parsed.ultimoCheckEm : null,
        ultimoResultado:
          parsed.ultimoResultado && typeof parsed.ultimoResultado === 'object'
            ? parsed.ultimoResultado
            : null,
      };
    } catch {
      return DEFAULT_UPDATE_PREFS;
    }
  },

  async setUpdatePreferences(prefs: UpdatePreferences): Promise<void> {
    try {
      await SecureStore.setItemAsync(KEY_UPDATE_PREFS, JSON.stringify(prefs));
    } catch (err) {
      console.warn('[AppSettings] Falha ao persistir update_prefs:', err);
    }
  },
};
