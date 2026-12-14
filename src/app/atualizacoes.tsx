import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, Download, RefreshCw } from 'lucide-react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { AppButton } from '@/components/ui/app-button';
import {
  AppSettingsService,
  type VersaoReleaseResumo,
} from '@/services/app-settings.service';
import {
  UpdateService,
  compararVersoesSemver,
  higienizarNotasRelease,
  obterVersaoInstalada,
  type UpdateCheckResult,
} from '@/services/update.service';
import { formatDateBR } from '@/utils/date';

function formatarTamanhoMb(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export default function AtualizacoesScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const versaoInstalada = obterVersaoInstalada().replace(/^v/i, '');
  const [autoCheck, setAutoCheck] = useState(true);
  const [resultado, setResultado] = useState<UpdateCheckResult | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [mostrarAnteriores, setMostrarAnteriores] = useState(false);

  const carregarEstadoLocal = useCallback(async () => {
    const prefs = await AppSettingsService.getUpdatePreferences();
    setAutoCheck(prefs.verificarAutomaticamente);
    setResultado(prefs.ultimoResultado);
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregarEstadoLocal();
    }, [carregarEstadoLocal]),
  );

  const verificarAgora = async () => {
    if (verificando) return;
    try {
      setVerificando(true);
      const res = await UpdateService.verificarAtualizacaoRemota();
      setResultado(res);
    } catch (err: any) {
      Alert.alert(
        'Sem conexão no momento',
        err?.message ??
          'Não foi possível procurar atualizações agora. Verifique sua internet e tente novamente.',
      );
    } finally {
      setVerificando(false);
    }
  };

  const toggleAutoCheck = async (valor: boolean) => {
    setAutoCheck(valor);
    const prefs = await AppSettingsService.getUpdatePreferences();
    await AppSettingsService.setUpdatePreferences({
      ...prefs,
      verificarAutomaticamente: valor,
    });
  };

  const abrirDownload = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Abrir download', `Acesse pelo navegador:\n${url}`);
    }
  };

  const temNovaVersao = Boolean(
    resultado && compararVersoesSemver(resultado.versaoMaisRecente, versaoInstalada) > 0,
  );
  const tamanhoApk = formatarTamanhoMb(resultado?.tamanhoApkBytes ?? null);

  const { versoesNovas, versaoAtualOuRecente, versoesAnteriores } = useMemo(() => {
    const listaBase: VersaoReleaseResumo[] =
      resultado?.historicoVersoes && resultado.historicoVersoes.length > 0
        ? resultado.historicoVersoes.map((v) => ({
            ...v,
            ehNova: compararVersoesSemver(v.versao, versaoInstalada) > 0,
          }))
        : resultado
        ? [
            {
              versao: resultado.versaoMaisRecente,
              titulo: `Versão ${resultado.versaoMaisRecente}`,
              publicadoEm: resultado.publicadoEm,
              mudancas: higienizarNotasRelease(
                resultado.notasRelease,
                resultado.versaoMaisRecente,
              ),
              ehNova: compararVersoesSemver(resultado.versaoMaisRecente, versaoInstalada) > 0,
            },
          ]
        : [
            {
              versao: versaoInstalada,
              titulo: `Versão ${versaoInstalada}`,
              publicadoEm: null,
              mudancas: higienizarNotasRelease('', versaoInstalada),
              ehNova: false,
            },
          ];

    const novas = listaBase.filter((v) => v.ehNova);
    const jaInstaladas = listaBase.filter((v) => !v.ehNova);

    return {
      versoesNovas: novas,
      versaoAtualOuRecente: jaInstaladas[0] ?? {
        versao: versaoInstalada,
        titulo: `Versão ${versaoInstalada}`,
        publicadoEm: null,
        mudancas: higienizarNotasRelease('', versaoInstalada),
        ehNova: false,
      },
      versoesAnteriores: jaInstaladas.slice(1),
    };
  }, [resultado, versaoInstalada]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Atualizações"
        subtitle="Novidades e melhorias do aplicativo"
        onBack={() => router.back()}
        noBorder
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Principal */}
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: temNovaVersao ? colors.primarySoft : colors.card,
              borderColor: temNovaVersao ? colors.primaryBorder : colors.border,
            },
            Shadows.card,
          ]}
        >
          <View style={styles.statusHeader}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: temNovaVersao ? colors.primary : colors.successSoft },
              ]}
            >
              <AppIcon
                name={temNovaVersao ? 'backup' : 'confirmar'}
                size={22}
                color={temNovaVersao ? colors.onPrimary : colors.success}
                accent={temNovaVersao ? colors.onPrimary : colors.accent}
              />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.statusTitle, { color: colors.text }]}>
                {temNovaVersao
                  ? `Nova versão ${resultado?.versaoMaisRecente} disponível`
                  : 'Aplicativo atualizado'}
              </Text>
              <Text style={[styles.statusSub, TabularNums, { color: colors.textSecondary }]}>
                Versão instalada neste celular: {versaoInstalada}
              </Text>
            </View>
          </View>

          {temNovaVersao && resultado ? (
            <>
              <View
                style={[
                  styles.backupHint,
                  { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder },
                ]}
              >
                <Text style={[styles.backupHintText, { color: colors.warning }]}>
                  Dica rápida: antes de instalar por cima, salve uma Cópia de Segurança na aba Mais.
                </Text>
              </View>

              <View style={styles.actionsStack}>
                <AppButton
                  title={
                    tamanhoApk
                      ? `Baixar Atualização (${tamanhoApk})`
                      : 'Baixar Atualização Oficial'
                  }
                  onPress={() => abrirDownload(resultado.urlDownloadApk || resultado.urlRelease)}
                  variant="primary"
                  size="lg"
                  icon={<Download size={17} color={colors.onPrimary} />}
                />
                <AppButton
                  title={verificando ? 'Verificando...' : 'Procurar Novamente'}
                  onPress={verificarAgora}
                  loading={verificando}
                  variant="outline"
                  size="md"
                  icon={<RefreshCw size={15} color={colors.primary} />}
                />
              </View>
            </>
          ) : (
            <View style={{ marginTop: 14 }}>
              <AppButton
                title={verificando ? 'Procurar...' : 'Procurar Nova Versão'}
                onPress={verificarAgora}
                loading={verificando}
                variant="primary"
                size="lg"
                icon={<RefreshCw size={16} color={colors.onPrimary} />}
              />
            </View>
          )}
        </View>

        {/* Lista de Mudanças de Cada Versão Nova */}
        {temNovaVersao && versoesNovas.length > 0 ? (
          <View style={styles.sectionGroup}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              {versoesNovas.length > 1
                ? `O que mudou nas ${versoesNovas.length} novas versões`
                : 'O que mudou na nova versão'}
            </Text>

            {versoesNovas.map((ver) => (
              <View
                key={ver.versao}
                style={[
                  styles.versionCard,
                  { backgroundColor: colors.card, borderColor: colors.primaryBorder },
                  Shadows.card,
                ]}
              >
                <View style={styles.versionHeader}>
                  <View style={[styles.versionBadge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.versionBadgeText, TabularNums, { color: colors.primary }]}>
                      {ver.titulo}
                    </Text>
                  </View>
                  {ver.publicadoEm ? (
                    <Text style={[styles.versionDate, TabularNums, { color: colors.textMuted }]}>
                      {formatDateBR(ver.publicadoEm)}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.bulletList}>
                  {ver.mudancas.map((item, idx) => (
                    <View key={`${ver.versao}-${idx}`} style={styles.bulletRow}>
                      <View style={[styles.bulletDot, { backgroundColor: colors.primary }]} />
                      <Text style={[styles.bulletText, { color: colors.text }]}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* O que há na versão atual */}
        <View style={styles.sectionGroup}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
            {temNovaVersao ? 'Sua versão atual' : 'O que há nesta versão'}
          </Text>

          <View
            style={[
              styles.versionCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            <View style={styles.versionHeader}>
              <View style={[styles.versionBadge, { backgroundColor: colors.backgroundElement }]}>
                <Text style={[styles.versionBadgeText, TabularNums, { color: colors.text }]}>
                  {versaoAtualOuRecente.titulo}
                </Text>
              </View>
              {versaoAtualOuRecente.publicadoEm ? (
                <Text style={[styles.versionDate, TabularNums, { color: colors.textMuted }]}>
                  {formatDateBR(versaoAtualOuRecente.publicadoEm)}
                </Text>
              ) : null}
            </View>

            <View style={styles.bulletList}>
              {versaoAtualOuRecente.mudancas.map((item, idx) => (
                <View key={`atual-${idx}`} style={styles.bulletRow}>
                  <View style={[styles.bulletDot, { backgroundColor: colors.success }]} />
                  <Text style={[styles.bulletText, { color: colors.text }]}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Histórico anterior compacto (sob demanda) */}
        {versoesAnteriores.length > 0 ? (
          <View style={styles.sectionGroup}>
            <TouchableOpacity
              style={[
                styles.historyToggle,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              activeOpacity={0.75}
              onPress={() => setMostrarAnteriores((v) => !v)}
            >
              <Text style={[styles.historyToggleText, { color: colors.textSecondary }]}>
                {mostrarAnteriores
                  ? 'Ocultar versões anteriores'
                  : `Ver versões anteriores (${versoesAnteriores.length})`}
              </Text>
              {mostrarAnteriores ? (
                <ChevronUp size={17} color={colors.textSecondary} />
              ) : (
                <ChevronDown size={17} color={colors.textSecondary} />
              )}
            </TouchableOpacity>

            {mostrarAnteriores
              ? versoesAnteriores.map((ver) => (
                  <View
                    key={ver.versao}
                    style={[
                      styles.versionCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.versionHeader}>
                      <Text style={[styles.oldVersionTitle, TabularNums, { color: colors.text }]}>
                        {ver.titulo}
                      </Text>
                      {ver.publicadoEm ? (
                        <Text style={[styles.versionDate, TabularNums, { color: colors.textMuted }]}>
                          {formatDateBR(ver.publicadoEm)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.bulletList}>
                      {ver.mudancas.map((item, idx) => (
                        <View key={`${ver.versao}-${idx}`} style={styles.bulletRow}>
                          <View
                            style={[styles.bulletDot, { backgroundColor: colors.borderStrong }]}
                          />
                          <Text style={[styles.bulletText, { color: colors.textSecondary }]}>
                            {item}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))
              : null}
          </View>
        ) : null}

        {/* Preferência de Verificação Automática */}
        <View
          style={[
            styles.prefsCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Text style={[styles.switchTitle, { color: colors.text }]}>
                Avisar quando sair nova versão
              </Text>
              <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                Verifica uma vez por dia quando houver internet, sem enviar nenhum dado do seu
                negócio.
              </Text>
            </View>
            <Switch
              value={autoCheck}
              onValueChange={toggleAutoCheck}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },
  statusCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  statusSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  backupHint: {
    marginTop: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 10,
  },
  backupHintText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  actionsStack: {
    gap: 10,
    marginTop: 14,
  },
  sectionGroup: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    paddingHorizontal: 4,
  },
  versionCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
  },
  versionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  versionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  versionBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  oldVersionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  versionDate: {
    fontSize: 12,
    fontWeight: '600',
  },
  bulletList: {
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    flexShrink: 0,
  },
  bulletText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
  },
  historyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  historyToggleText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  prefsCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    paddingRight: 8,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  switchDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
});
