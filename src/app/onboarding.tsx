import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  PanResponder,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, Check } from 'lucide-react-native';
import { Logo } from '@/components/brand/Logo';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AppButton } from '@/components/ui/app-button';
import {
  AppSettingsService,
  TERMOS_USO_VERSAO_ATUAL,
} from '@/services/app-settings.service';
import { nowISO } from '@/utils/date';

const { width } = Dimensions.get('window');

interface Slide {
  id: string;
  icon?: IconName;
  useLogoTile?: boolean;
  badge: string;
  titulo: string;
  descricao: string;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { topInset, bottomInset } = useAppSafeArea();

  const [indiceAtual, setIndiceAtual] = useState(0);
  const [nomeNegocio, setNomeNegocio] = useState('');
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [fadeAnim] = useState(() => new Animated.Value(1));
  const [slideXAnim] = useState(() => new Animated.Value(0));
  const [iconScaleAnim] = useState(() => new Animated.Value(1));
  const [progressAnim] = useState(() => new Animated.Value(0));

  const slides: Slide[] = [
    {
      id: '1',
      useLogoTile: true,
      badge: 'SEU NEGÓCIO ORGANIZADO',
      titulo: 'Controle simples para quem trabalha por conta',
      descricao:
        'Anote vendas, produtos em estoque, caixa, fiado, contas a pagar e ordens de serviço direto no celular — mesmo sem internet.',
    },
    {
      id: '2',
      icon: 'pdv',
      badge: 'CONTAS NA PONTA DO LÁPIS',
      titulo: 'Saiba quanto vendeu e quanto sobrou limpo',
      descricao:
        'Calcule troco na hora, desconte a taxa da maquininha, acompanhe quem deve na caderneta e envie comprovantes em PDF.',
    },
    {
      id: '3',
      icon: 'cofre',
      badge: '100% NO SEU CELULAR',
      titulo: 'Sem mensalidade e sem cobrança automática',
      descricao:
        'O app é o seu livro de registros particular: não movimenta dinheiro, não emite nota fiscal e guarda tudo só no seu aparelho.',
    },
  ];

  useEffect(() => {
    let mounted = true;
    AppSettingsService.isPresentationSeen().then((seen) => {
      if (seen && mounted) {
        setIndiceAtual(slides.length - 1);
        progressAnim.setValue(slides.length - 1);
      }
    });
    return () => {
      mounted = false;
    };
  }, [progressAnim, slides.length]);

  const mudarSlide = useCallback(
    (proximoIndice: number) => {
      const dir = proximoIndice > indiceAtual ? 1 : -1;
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 125,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(slideXAnim, {
          toValue: -24 * dir,
          duration: 125,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setIndiceAtual(proximoIndice);
        slideXAnim.setValue(24 * dir);
        iconScaleAnim.setValue(0.88);
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 210,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(slideXAnim, {
            toValue: 0,
            speed: 22,
            bounciness: 5,
            useNativeDriver: true,
          }),
          Animated.spring(iconScaleAnim, {
            toValue: 1,
            speed: 20,
            bounciness: 7,
            useNativeDriver: true,
          }),
        ]).start();
      });
    },
    [fadeAnim, iconScaleAnim, indiceAtual, slideXAnim],
  );

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: indiceAtual,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [indiceAtual, progressAnim]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1, 2],
    outputRange: ['33.33%', '66.66%', '100%'],
  });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gs) =>
          Math.abs(gs.dx) > 18 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.5,
        onPanResponderRelease: (_evt, gs) => {
          if (gs.dx < -36 && indiceAtual < 2) {
            mudarSlide(indiceAtual + 1);
          } else if (gs.dx > 36 && indiceAtual > 0) {
            mudarSlide(indiceAtual - 1);
          }
        },
      }),
    [indiceAtual, mudarSlide],
  );

  const concluirOnboarding = async () => {
    if (!aceitouTermos) return;

    const nomeLimpo = nomeNegocio.trim();
    if (nomeLimpo) {
      const existente = await AppSettingsService.getAuthUser();
      await AppSettingsService.setAuthUser({
        id: existente?.id ?? `local-${Date.now()}`,
        nome: existente?.nome || nomeLimpo,
        nomeFantasia: nomeLimpo,
        documentoLoja: existente?.documentoLoja,
        telefoneLoja: existente?.telefoneLoja,
        email: existente?.email ?? 'operador@local',
        fotoUrl: existente?.fotoUrl ?? null,
        provedor: 'LOCAL',
        criadoEm: existente?.criadoEm ?? nowISO(),
      });
    }

    await AppSettingsService.setTermosAceite({
      aceito: true,
      versao: TERMOS_USO_VERSAO_ATUAL,
      aceitoEm: nowISO(),
    });
    await AppSettingsService.setOnboardingCompleted(true);
    router.replace('/(tabs)');
  };

  const handleProximo = async () => {
    if (indiceAtual < slides.length - 1) {
      mudarSlide(indiceAtual + 1);
    } else {
      await concluirOnboarding();
    }
  };

  const isUltimoSlide = indiceAtual === slides.length - 1;
  const slideAtual = slides[indiceAtual];

  return (
    <KeyboardAvoidingView
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: topInset + 8,
          paddingBottom: bottomInset + 20,
        },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View>
        <View style={styles.topBar}>
          <View style={styles.dotsRow}>
            {slides.map((_, i) => (
              <TouchableOpacity
                key={i}
                activeOpacity={0.7}
                onPress={() => {
                  if (i !== indiceAtual) mudarSlide(i);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: i === indiceAtual ? colors.primary : colors.borderStrong,
                      width: i === indiceAtual ? 26 : 8,
                    },
                  ]}
                />
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.stepCounter, { color: colors.textSecondary }]}>
            Passo {indiceAtual + 1} de {slides.length}
          </Text>

          {!isUltimoSlide ? (
            <TouchableOpacity
              onPress={() => mudarSlide(slides.length - 1)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.skipText, { color: colors.textSecondary }]}>Pular</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 34 }} />
          )}
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: colors.primary, width: progressWidth },
            ]}
          />
        </View>
      </View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.centerArea,
          {
            opacity: fadeAnim,
            transform: [{ translateX: slideXAnim }],
          },
        ]}
      >
        <Animated.View style={{ transform: [{ scale: iconScaleAnim }] }}>
          {slideAtual.useLogoTile ? (
            <View style={styles.logoWrap}>
              <Logo variant="tile" height={96} />
            </View>
          ) : (
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
              ]}
            >
              <AppIcon
                name={slideAtual.icon ?? 'painel'}
                size={44}
                color={colors.primary}
                accent={colors.accent}
              />
            </View>
          )}
        </Animated.View>

        <View style={[styles.badgePill, { backgroundColor: colors.primarySoft }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>{slideAtual.badge}</Text>
        </View>

        <Text style={[styles.title, { color: colors.text }]}>{slideAtual.titulo}</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {slideAtual.descricao}
        </Text>

        {isUltimoSlide ? (
          <>
            <TextInput
              style={[
                styles.businessInput,
                {
                  color: colors.text,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Nome do seu negócio (opcional)"
              placeholderTextColor={colors.textMuted}
              value={nomeNegocio}
              onChangeText={setNomeNegocio}
              returnKeyType="done"
            />

            <TouchableOpacity
              style={[
                styles.consentBox,
                {
                  backgroundColor: aceitouTermos ? colors.primarySoft : colors.card,
                  borderColor: aceitouTermos ? colors.primary : colors.borderStrong,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => setAceitouTermos((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: aceitouTermos }}
              accessibilityLabel="Li e concordo com os Termos de Uso e Política de Privacidade"
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: aceitouTermos ? colors.primary : colors.background,
                    borderColor: aceitouTermos ? colors.primary : colors.borderStrong,
                  },
                ]}
              >
                {aceitouTermos ? <Check size={14} color={colors.onPrimary} strokeWidth={3} /> : null}
              </View>
              <Text style={[styles.consentLabel, { color: colors.text }]}>
                Li e concordo com os Termos de Uso e a Política de Privacidade. Entendo que os
                dados ficam apenas neste celular (sem nuvem), que o app não emite nota fiscal e não
                substitui contador.
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </Animated.View>

      <View style={styles.bottomArea}>
        <AppButton
          title={isUltimoSlide ? 'Começar a Usar' : 'Continuar'}
          onPress={handleProximo}
          disabled={isUltimoSlide && !aceitouTermos}
          iconPosition={isUltimoSlide ? 'left' : 'right'}
          icon={
            isUltimoSlide ? (
              <AppIcon
                name="confirmar"
                size={18}
                color={colors.onPrimary}
                accent={colors.onPrimary}
                strokeWidth={2.4}
              />
            ) : (
              <ArrowRight size={18} color={colors.onPrimary} />
            )
          }
          variant="primary"
          size="lg"
        />

        <TouchableOpacity
          style={styles.termsLink}
          activeOpacity={0.7}
          onPress={() => router.push('/termos-uso')}
        >
          <Text style={[styles.termsText, { color: colors.textSecondary }]}>
            Ler{' '}
            <Text style={{ color: colors.primary, fontWeight: '700' }}>
              Termos de Uso e Política de Privacidade
            </Text>{' '}
            completos
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  stepCounter: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  businessInput: {
    width: '100%',
    height: 48,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
    marginTop: 16,
  },
  consentBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    marginTop: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  consentLabel: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  centerArea: {
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  logoWrap: {
    marginBottom: 20,
  },
  iconContainer: {
    width: 92,
    height: 92,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  badgePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    marginBottom: 14,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 30,
    marginBottom: 10,
  },
  description: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    fontWeight: '500',
    maxWidth: width * 0.86,
  },
  bottomArea: {
    width: '100%',
    paddingTop: 12,
  },
  termsLink: {
    marginTop: 12,
    alignItems: 'center',
  },
  termsText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
});
