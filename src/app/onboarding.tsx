import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, Check, Moon, Smartphone, Sun } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { appConfiguracoes } from '@/database/schema';
import { Logo } from '@/components/brand/Logo';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AppButton } from '@/components/ui/app-button';
import {
  autenticarOperadorLocal,
  verificarDisponibilidadeBiometria,
} from '@/components/security/app-security-gate';
import {
  AppSettingsService,
  TERMOS_USO_VERSAO_ATUAL,
  type SecurityPreferences,
  type ThemePreference,
} from '@/services/app-settings.service';
import { nowISO } from '@/utils/date';

interface Slide {
  id: string;
  icon?: IconName;
  useLogoTile?: boolean;
  badge: string;
  titulo: string;
  descricao: string;
}

const SLIDES: Slide[] = [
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
  {
    id: '4',
    icon: 'configuracoes',
    badge: 'CONFIGURAÇÃO INICIAL',
    titulo: 'Deixe o aplicativo do seu jeito',
    descricao:
      'Personalize o nome do seu negócio, a aparência e a proteção de acesso antes de começar.',
  },
];

export default function OnboardingScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { width: rawWidth } = useWindowDimensions();
  const pageWidth = Math.max(rawWidth, 320);

  const { colors, themeMode, setThemeMode } = useAppTheme();
  const { topInset, bottomInset } = useAppSafeArea();

  const [indiceAtual, setIndiceAtual] = useState(0);
  const [nomeNegocio, setNomeNegocio] = useState('');
  const [nomeOperador, setNomeOperador] = useState('');
  const [secPrefs, setSecPrefs] = useState<SecurityPreferences>({
    biometriaAtiva: false,
    protegerCapturaTela: false,
  });
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const indiceAtualRef = useRef(0);
  const pageWidthRef = useRef(pageWidth);
  const pendingInitialJumpRef = useRef<number | null>(null);

  useEffect(() => {
    pageWidthRef.current = pageWidth;
    pagerRef.current?.scrollTo({
      x: indiceAtualRef.current * pageWidth,
      y: 0,
      animated: false,
    });
  }, [pageWidth]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AppSettingsService.isPresentationSeen(),
      AppSettingsService.getAuthUser(),
      AppSettingsService.getSecurityPrefs(),
    ]).then(([seen, perfil, sec]) => {
      if (!mounted) return;
      if (perfil) {
        setNomeNegocio(perfil.nomeFantasia ?? '');
        setNomeOperador(perfil.nome === perfil.nomeFantasia ? '' : perfil.nome ?? '');
      }
      setSecPrefs(sec);
      if (seen) {
        const lastIdx = SLIDES.length - 1;
        indiceAtualRef.current = lastIdx;
        pendingInitialJumpRef.current = lastIdx;
        setIndiceAtual(lastIdx);
        requestAnimationFrame(() => {
          pagerRef.current?.scrollTo({
            x: lastIdx * pageWidthRef.current,
            y: 0,
            animated: false,
          });
        });
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const irParaSlide = useCallback(
    (proximoIndice: number, animated = true) => {
      const alvo = Math.max(0, Math.min(SLIDES.length - 1, proximoIndice));
      Keyboard.dismiss();
      indiceAtualRef.current = alvo;
      setIndiceAtual(alvo);
      pagerRef.current?.scrollTo({
        x: alvo * pageWidth,
        y: 0,
        animated,
      });
    },
    [pageWidth],
  );

  useEffect(() => {
    if (Platform.OS !== 'android' || indiceAtual === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      irParaSlide(indiceAtualRef.current - 1);
      return true;
    });
    return () => sub.remove();
  }, [indiceAtual, irParaSlide]);

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const novoIndice = Math.max(
        0,
        Math.min(SLIDES.length - 1, Math.round(offsetX / pageWidth)),
      );
      if (novoIndice !== indiceAtualRef.current) {
        Keyboard.dismiss();
        indiceAtualRef.current = novoIndice;
        setIndiceAtual(novoIndice);
      }
    },
    [pageWidth],
  );

  const handlePagerContentSizeChange = useCallback(() => {
    if (pendingInitialJumpRef.current !== null) {
      const alvo = pendingInitialJumpRef.current;
      pendingInitialJumpRef.current = null;
      pagerRef.current?.scrollTo({
        x: alvo * pageWidthRef.current,
        y: 0,
        animated: false,
      });
    }
  }, []);

  const isEtapaConfiguracao = indiceAtual === SLIDES.length - 1;

  const handleToggleBiometriaInicial = async (ativo: boolean) => {
    if (ativo) {
      const disp = await verificarDisponibilidadeBiometria();
      if (!disp.moduloNativoAtivo) {
        Alert.alert(
          'Recurso Indisponível Aqui',
          'O bloqueio por digital ou senha do aparelho funciona na versão instalada diretamente no Android.',
        );
        return;
      }
      if (!disp.possuiCredencialCadastrada) {
        Alert.alert(
          'Sem Senha no Aparelho',
          'Cadastre uma impressão digital, rosto ou PIN nas Configurações do seu celular antes de ativar esta proteção.',
        );
        return;
      }
      const ok = await autenticarOperadorLocal(
        'Confirme sua digital ou senha para ativar o bloqueio do aplicativo',
        { exigirCredencial: true },
      );
      if (!ok) return;
    }

    const atualizado: SecurityPreferences = { ...secPrefs, biometriaAtiva: ativo };
    setSecPrefs(atualizado);
    await AppSettingsService.setSecurityPrefs(atualizado);
  };

  const handleToggleCapturaInicial = async (ativo: boolean) => {
    const atualizado: SecurityPreferences = { ...secPrefs, protegerCapturaTela: ativo };
    setSecPrefs(atualizado);
    await AppSettingsService.setSecurityPrefs(atualizado);
  };

  const concluirOnboarding = async () => {
    if (!aceitouTermos || salvando) return;
    try {
      setSalvando(true);
      const lojaLimpa = nomeNegocio.trim();
      const operadorLimpo = nomeOperador.trim();

      if (lojaLimpa || operadorLimpo) {
        const existente = await AppSettingsService.getAuthUser();
        const nomePrincipal = operadorLimpo || existente?.nome || lojaLimpa;
        const fantasia = lojaLimpa || existente?.nomeFantasia || nomePrincipal;

        await AppSettingsService.setAuthUser({
          id: existente?.id ?? `local-${Date.now()}`,
          nome: nomePrincipal,
          nomeFantasia: fantasia,
          documentoLoja: existente?.documentoLoja,
          telefoneLoja: existente?.telefoneLoja,
          email: existente?.email ?? 'operador@local',
          fotoUrl: existente?.fotoUrl ?? null,
          provedor: 'LOCAL',
          criadoEm: existente?.criadoEm ?? nowISO(),
        });

        await db
          .insert(appConfiguracoes)
          .values({ chave: 'nome_fantasia', valor: fantasia, updatedAt: nowISO() })
          .onConflictDoUpdate({
            target: appConfiguracoes.chave,
            set: { valor: fantasia, updatedAt: nowISO() },
          });
      }

      await AppSettingsService.setSecurityPrefs(secPrefs);
      await AppSettingsService.setTermosAceite({
        aceito: true,
        versao: TERMOS_USO_VERSAO_ATUAL,
        aceitoEm: nowISO(),
      });
      await AppSettingsService.setOnboardingCompleted(true);
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Erro ao salvar configuração', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const handleProximo = async () => {
    if (!isEtapaConfiguracao) {
      irParaSlide(indiceAtual + 1);
    } else {
      await concluirOnboarding();
    }
  };

  return (
    <KeyboardAvoidingView
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: topInset + 8,
          paddingBottom: bottomInset + 18,
        },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.headerWrap}>
        <View style={styles.topBar}>
          <View style={styles.dotsRow}>
            {SLIDES.map((slide, i) => (
              <TouchableOpacity
                key={slide.id}
                activeOpacity={0.7}
                onPress={() => {
                  if (i !== indiceAtual) irParaSlide(i);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: i === indiceAtual ? colors.primary : colors.borderStrong,
                      width: i === indiceAtual ? 24 : 8,
                    },
                  ]}
                />
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.stepCounter, { color: colors.textSecondary }]}>
            Passo {indiceAtual + 1} de {SLIDES.length}
          </Text>

          {!isEtapaConfiguracao ? (
            <TouchableOpacity
              onPress={() => irParaSlide(SLIDES.length - 1)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.skipText, { color: colors.textSecondary }]}>Pular</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => irParaSlide(indiceAtual - 1)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.skipText, { color: colors.primary }]}>Voltar</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.primary,
                width: `${((indiceAtual + 1) / SLIDES.length) * 100}%`,
              },
            ]}
          />
        </View>
      </View>

      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        directionalLockEnabled
        keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={handleMomentumScrollEnd}
        onContentSizeChange={handlePagerContentSizeChange}
        style={styles.pager}
        contentContainerStyle={styles.pagerContent}
      >
        {SLIDES.map((slide, index) => {
          const isSetupSlide = index === SLIDES.length - 1;

          if (!isSetupSlide) {
            return (
              <View key={slide.id} style={[styles.page, { width: pageWidth }]}>
                <View style={styles.centerArea}>
                  {slide.useLogoTile ? (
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
                        name={slide.icon ?? 'painel'}
                        size={44}
                        color={colors.primary}
                        accent={colors.accent}
                      />
                    </View>
                  )}

                  <View style={[styles.badgePill, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.badgeText, { color: colors.primary }]}>{slide.badge}</Text>
                  </View>

                  <Text style={[styles.title, { color: colors.text }]}>{slide.titulo}</Text>
                  <Text style={[styles.description, { color: colors.textSecondary }]}>
                    {slide.descricao}
                  </Text>
                </View>
              </View>
            );
          }

          return (
            <View key={slide.id} style={[styles.page, { width: pageWidth }]}>
              <ScrollView
                style={styles.setupScroll}
                contentContainerStyle={styles.setupScrollContent}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.setupIntro}>
                  <View style={[styles.badgePill, { backgroundColor: colors.primarySoft, marginBottom: 8 }]}>
                    <Text style={[styles.badgeText, { color: colors.primary }]}>{slide.badge}</Text>
                  </View>
                  <Text style={[styles.setupTitle, { color: colors.text }]}>{slide.titulo}</Text>
                  <Text style={[styles.setupDesc, { color: colors.textSecondary }]}>
                    {slide.descricao}
                  </Text>
                </View>

                {/* 1. Identificação da Loja */}
                <View
                  style={[
                    styles.setupCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    Shadows.card,
                  ]}
                >
                  <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
                    1. Seu Negócio (Opcional)
                  </Text>
                  <TextInput
                    style={[
                      styles.businessInput,
                      {
                        color: colors.text,
                        backgroundColor: colors.backgroundElement,
                        borderColor: colors.border,
                      },
                    ]}
                    placeholder="Nome da loja ou negócio (ex.: Salão da Ana)"
                    placeholderTextColor={colors.textMuted}
                    value={nomeNegocio}
                    onChangeText={setNomeNegocio}
                    returnKeyType="next"
                  />
                  <TextInput
                    style={[
                      styles.businessInput,
                      {
                        color: colors.text,
                        backgroundColor: colors.backgroundElement,
                        borderColor: colors.border,
                        marginTop: 10,
                      },
                    ]}
                    placeholder="Seu nome"
                    placeholderTextColor={colors.textMuted}
                    value={nomeOperador}
                    onChangeText={setNomeOperador}
                    returnKeyType="done"
                  />
                </View>

                {/* 2. Aparência */}
                <View
                  style={[
                    styles.setupCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    Shadows.card,
                  ]}
                >
                  <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
                    2. Aparência do Aplicativo
                  </Text>
                  <View style={[styles.themeBar, { backgroundColor: colors.backgroundElement }]}>
                    {(
                      [
                        { key: 'light', label: 'Claro', Icon: Sun },
                        { key: 'dark', label: 'Escuro', Icon: Moon },
                        { key: 'system', label: 'Automático', Icon: Smartphone },
                      ] as const
                    ).map(({ key, label, Icon }) => {
                      const ativo = themeMode === key;
                      return (
                        <TouchableOpacity
                          key={key}
                          activeOpacity={0.8}
                          onPress={() => setThemeMode(key as ThemePreference)}
                          style={[
                            styles.themeBtn,
                            { backgroundColor: ativo ? colors.primary : 'transparent' },
                          ]}
                        >
                          <Icon
                            size={14}
                            color={ativo ? colors.onPrimary : colors.textSecondary}
                            strokeWidth={2.2}
                          />
                          <Text
                            style={[
                              styles.themeBtnText,
                              { color: ativo ? colors.onPrimary : colors.text },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                          >
                            {label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* 3. Segurança Inicial */}
                <View
                  style={[
                    styles.setupCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    Shadows.card,
                  ]}
                >
                  <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
                    3. Bloqueio e Privacidade
                  </Text>

                  <View style={[styles.switchRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.text }]}>
                        Pedir digital ou senha do celular
                      </Text>
                      <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                        Tranca suas vendas e caixa ao abrir ou sair do app.
                      </Text>
                    </View>
                    <Switch
                      value={secPrefs.biometriaAtiva}
                      onValueChange={handleToggleBiometriaInicial}
                      trackColor={{ false: colors.borderStrong, true: colors.primary }}
                    />
                  </View>

                  <View style={[styles.switchRow, { borderBottomWidth: 0, paddingBottom: 2 }]}>
                    <View style={styles.switchInfo}>
                      <Text style={[styles.switchTitle, { color: colors.text }]}>
                        Bloquear print da tela
                      </Text>
                      <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                        Esconde seus valores ao trocar de aplicativo.
                      </Text>
                    </View>
                    <Switch
                      value={secPrefs.protegerCapturaTela}
                      onValueChange={handleToggleCapturaInicial}
                      trackColor={{ false: colors.borderStrong, true: colors.primary }}
                    />
                  </View>
                </View>

                {/* 4. Aceite Expresso */}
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
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.bottomArea}>
        <AppButton
          title={isEtapaConfiguracao ? 'Começar a Usar' : 'Continuar'}
          onPress={handleProximo}
          loading={salvando}
          disabled={isEtapaConfiguracao && !aceitouTermos}
          iconPosition={isEtapaConfiguracao ? 'left' : 'right'}
          icon={
            isEtapaConfiguracao ? (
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
    paddingHorizontal: 0,
    justifyContent: 'space-between',
  },
  headerWrap: {
    paddingHorizontal: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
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
  pager: {
    flex: 1,
  },
  pagerContent: {
    flexGrow: 1,
  },
  page: {
    flex: 1,
  },
  centerArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  setupScroll: {
    flex: 1,
  },
  setupScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
  },
  setupIntro: {
    alignItems: 'center',
    marginBottom: 14,
  },
  setupTitle: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  setupDesc: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  setupCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  cardSectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 10,
  },
  businessInput: {
    width: '100%',
    height: 46,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    fontSize: 14.5,
  },
  themeBar: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 4,
    gap: 4,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 9,
    borderRadius: Radius.sm,
  },
  themeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  switchInfo: {
    flex: 1,
    paddingRight: 8,
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  switchDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  consentBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    marginTop: 2,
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
    fontSize: 12,
    lineHeight: 17.5,
    fontWeight: '500',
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
    paddingHorizontal: 8,
  },
  bottomArea: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  termsLink: {
    marginTop: 10,
    alignItems: 'center',
  },
  termsText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
});
