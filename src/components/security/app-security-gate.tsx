import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Logo } from '@/components/brand/Logo';
import { AppIcon } from '@/components/brand/AppIcon';
import { AppButton } from '@/components/ui/app-button';
import { FadeSlideIn } from '@/components/ui/animated-primitives';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  AppSettingsService,
  type SecurityPreferences,
} from '@/services/app-settings.service';

const hasLocalAuthNative = Boolean(requireOptionalNativeModule('ExpoLocalAuthentication'));
const hasScreenCaptureNative = Boolean(requireOptionalNativeModule('ExpoScreenCapture'));

let LocalAuthPkg: typeof import('expo-local-authentication') | null = null;
if (hasLocalAuthNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    LocalAuthPkg = require('expo-local-authentication');
  } catch {
    LocalAuthPkg = null;
  }
}

let ScreenCapturePkg: typeof import('expo-screen-capture') | null = null;
if (hasScreenCaptureNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ScreenCapturePkg = require('expo-screen-capture');
  } catch {
    ScreenCapturePkg = null;
  }
}

const SCREEN_CAPTURE_KEY = 'micro-erp-privacy-shield';
const BACKGROUND_LOCK_THRESHOLD_MS = 15_000;

/**
 * Verifica se o hardware do dispositivo suporta e possui biometria ou PIN cadastrado.
 */
export async function verificarDisponibilidadeBiometria(): Promise<{
  moduloNativoAtivo: boolean;
  possuiHardware: boolean;
  possuiCredencialCadastrada: boolean;
}> {
  if (!LocalAuthPkg) {
    return {
      moduloNativoAtivo: false,
      possuiHardware: false,
      possuiCredencialCadastrada: false,
    };
  }
  try {
    const [possuiHardware, nivel] = await Promise.all([
      LocalAuthPkg.hasHardwareAsync(),
      LocalAuthPkg.getEnrolledLevelAsync(),
    ]);
    return {
      moduloNativoAtivo: true,
      possuiHardware,
      possuiCredencialCadastrada: nivel > LocalAuthPkg.SecurityLevel.NONE,
    };
  } catch {
    return {
      moduloNativoAtivo: false,
      possuiHardware: false,
      possuiCredencialCadastrada: false,
    };
  }
}

/**
 * Solicita confirmação biométrica ou senha do aparelho antes de ações sensíveis.
 * Política Fail-Closed: erros no subsistema biométrico bloqueiam a ação (retornam false).
 */
export async function autenticarOperadorLocal(
  mensagem = 'Confirme sua identidade para continuar',
  opcoes?: { exigirCredencial?: boolean },
): Promise<boolean> {
  if (!LocalAuthPkg) {
    return opcoes?.exigirCredencial ? false : true;
  }
  try {
    const nivel = await LocalAuthPkg.getEnrolledLevelAsync();
    if (nivel <= LocalAuthPkg.SecurityLevel.NONE) {
      return opcoes?.exigirCredencial ? false : true;
    }
    const res = await LocalAuthPkg.authenticateAsync({
      promptMessage: mensagem,
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
    });
    return Boolean(res.success);
  } catch {
    // Fail-closed: nunca autoriza operação sensível se a autenticação falhar
    return false;
  }
}

async function aplicarPoliticaCapturaTela(proteger: boolean): Promise<void> {
  if (!ScreenCapturePkg) return;
  try {
    if (proteger) {
      await ScreenCapturePkg.preventScreenCaptureAsync(SCREEN_CAPTURE_KEY);
      if (Platform.OS === 'ios') {
        await ScreenCapturePkg.enableAppSwitcherProtectionAsync(0.7);
      }
    } else {
      await ScreenCapturePkg.allowScreenCaptureAsync(SCREEN_CAPTURE_KEY);
      if (Platform.OS === 'ios') {
        await ScreenCapturePkg.disableAppSwitcherProtectionAsync();
      }
    }
  } catch (err) {
    console.warn('[AppSecurityGate] Aviso ao ajustar proteção de captura de tela:', err);
  }
}

interface AppSecurityGateProps {
  children: React.ReactNode;
}

export function AppSecurityGate({ children }: AppSecurityGateProps) {
  const { colors } = useAppTheme();
  const { topInset, bottomInset } = useAppSafeArea();

  const [initializing, setInitializing] = useState(true);
  const [prefs, setPrefs] = useState<SecurityPreferences>({
    biometriaAtiva: false,
    protegerCapturaTela: false,
  });
  const [locked, setLocked] = useState(false);
  const [emSegundoPlano, setEmSegundoPlano] = useState(false);
  const [autenticando, setAutenticando] = useState(false);
  const backgroundTimestampRef = useRef<number | null>(null);
  const isAuthenticatingPromptRef = useRef(false);

  const dispararDesbloqueio = useCallback(async () => {
    if (!LocalAuthPkg || isAuthenticatingPromptRef.current) return;
    try {
      isAuthenticatingPromptRef.current = true;
      setAutenticando(true);

      const nivel = await LocalAuthPkg.getEnrolledLevelAsync();
      if (nivel <= LocalAuthPkg.SecurityLevel.NONE) {
        // Se o usuário removeu o PIN/biometria nas configurações do SO, desativa bloqueio sem travar indefinidamente
        setLocked(false);
        return;
      }

      const resultado = await LocalAuthPkg.authenticateAsync({
        promptMessage: 'Desbloquear Micro ERP',
        cancelLabel: 'Cancelar',
        disableDeviceFallback: false,
      });

      if (resultado.success) {
        setLocked(false);
      }
    } catch {
      // Fail-closed: mantém tela trancada até autenticação explícita bem-sucedida
    } finally {
      setAutenticando(false);
      isAuthenticatingPromptRef.current = false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    AppSettingsService.getSecurityPrefs()
      .then(async (initialPrefs) => {
        if (!mounted) return;
        setPrefs(initialPrefs);
        await aplicarPoliticaCapturaTela(initialPrefs.protegerCapturaTela);

        if (initialPrefs.biometriaAtiva && LocalAuthPkg) {
          setLocked(true);
          setInitializing(false);
          setTimeout(() => {
            if (mounted) dispararDesbloqueio();
          }, 120);
        } else {
          setInitializing(false);
        }
      })
      .catch(() => {
        if (mounted) setInitializing(false);
      });

    const unsubscribe = AppSettingsService.subscribeSecurityPrefs((nextPrefs) => {
      setPrefs(nextPrefs);
      aplicarPoliticaCapturaTela(nextPrefs.protegerCapturaTela);
      if (!nextPrefs.biometriaAtiva) {
        setLocked(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [dispararDesbloqueio]);

  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      const protecaoAtiva = prefs.biometriaAtiva || prefs.protegerCapturaTela;

      if (nextState === 'inactive' || nextState === 'background') {
        if (protecaoAtiva) {
          setEmSegundoPlano(true);
        }
        if (nextState === 'background' && prefs.biometriaAtiva && LocalAuthPkg) {
          backgroundTimestampRef.current = Date.now();
        }
      } else if (nextState === 'active') {
        setEmSegundoPlano(false);
        if (prefs.biometriaAtiva && LocalAuthPkg && backgroundTimestampRef.current !== null) {
          const elapsed = Date.now() - backgroundTimestampRef.current;
          backgroundTimestampRef.current = null;
          if (elapsed >= BACKGROUND_LOCK_THRESHOLD_MS && !isAuthenticatingPromptRef.current) {
            setLocked(true);
            setTimeout(() => {
              dispararDesbloqueio();
            }, 150);
          }
        }
      }
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [dispararDesbloqueio, prefs.biometriaAtiva, prefs.protegerCapturaTela]);

  useEffect(() => {
    if (!locked || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [locked]);

  if (initializing) {
    return (
      <View
        style={[
          styles.splashShield,
          {
            backgroundColor: colors.background,
            paddingTop: topInset,
            paddingBottom: bottomInset,
          },
        ]}
      >
        <Logo variant="tile" height={72} />
        <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 18 }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {children}

      {emSegundoPlano && !locked ? (
        <View
          style={[
            styles.privacyCurtain,
            {
              backgroundColor: colors.background,
              paddingTop: topInset,
              paddingBottom: bottomInset,
            },
          ]}
        >
          <Logo variant="tile" height={72} />
        </View>
      ) : null}

      {locked ? (
        <View
          style={[
            styles.lockOverlay,
            {
              backgroundColor: colors.background,
              paddingTop: topInset + 24,
              paddingBottom: bottomInset + 28,
            },
          ]}
        >
          <FadeSlideIn duration={220} distance={14} style={styles.lockCardWrap}>
            <View
              style={[
                styles.lockCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.floating,
              ]}
            >
              <Logo variant="tile" height={72} />

              <View style={[styles.lockBadge, { backgroundColor: colors.primarySoft }]}>
                <AppIcon name="cofre" size={14} color={colors.primary} accent={colors.accent} />
                <Text style={[styles.lockBadgeText, { color: colors.primary }]}>
                  APP PROTEGIDO
                </Text>
              </View>

              <Text style={[styles.lockTitle, { color: colors.text }]}>
                Seu Negócio Está Trancado
              </Text>
              <Text style={[styles.lockDesc, { color: colors.textSecondary }]}>
                Use sua impressão digital, rosto ou a senha do celular para ver suas vendas e seu caixa.
              </Text>

              <View style={styles.lockBtnWrap}>
                <AppButton
                  title="Entrar com Digital ou Senha"
                  onPress={dispararDesbloqueio}
                  loading={autenticando}
                  variant="primary"
                  size="lg"
                />
              </View>
            </View>
          </FadeSlideIn>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  splashShield: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyCurtain: {
    ...StyleSheet.absoluteFill,
    zIndex: 9998,
    elevation: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    elevation: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  lockCardWrap: {
    width: '100%',
    maxWidth: 380,
  },
  lockCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    marginTop: 18,
    marginBottom: 12,
  },
  lockBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  lockTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 8,
  },
  lockDesc: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  lockBtnWrap: {
    width: '100%',
  },
});
