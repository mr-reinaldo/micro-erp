import React, { useCallback, useState } from 'react';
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
import { Download, ExternalLink, RefreshCw } from 'lucide-react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { AppButton } from '@/components/ui/app-button';
import { AppSettingsService } from '@/services/app-settings.service';
import {
  URL_RELEASES_OFICIAL,
  UpdateService,
  obterVersaoInstalada,
  type UpdateCheckResult,
} from '@/services/update.service';
import { formatDateBR, formatDateTimeBR } from '@/utils/date';

function formatarTamanhoMb(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export default function AtualizacoesScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const versaoInstalada = obterVersaoInstalada();
  const [autoCheck, setAutoCheck] = useState(true);
  const [ultimoCheckEm, setUltimoCheckEm] = useState<string | null>(null);
  const [resultado, setResultado] = useState<UpdateCheckResult | null>(null);
  const [verificando, setVerificando] = useState(false);

  const carregarEstadoLocal = useCallback(async () => {
    const prefs = await AppSettingsService.getUpdatePreferences();
    setAutoCheck(prefs.verificarAutomaticamente);
    setUltimoCheckEm(prefs.ultimoCheckEm);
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
      setUltimoCheckEm(res.verificadoEm);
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

  const abrirUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Abrir link', `Acesse pelo navegador:\n${url}`);
    }
  };

  const temNovaVersao = Boolean(
    resultado?.atualizacaoDisponivel && resultado.versaoMaisRecente !== versaoInstalada,
  );
  const tamanhoApk = formatarTamanhoMb(resultado?.tamanhoApkBytes ?? null);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Atualizações"
        subtitle="Mantenha seu aplicativo sempre em dia"
        onBack={() => router.back()}
        noBorder
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Atual */}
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
                  ? `Nova versão v${resultado?.versaoMaisRecente} disponível!`
                  : resultado
                  ? 'Seu aplicativo está atualizado'
                  : `Versão instalada: v${versaoInstalada}`}
              </Text>
              <Text style={[styles.statusSub, TabularNums, { color: colors.textSecondary }]}>
                Versão no aparelho: v{versaoInstalada}
                {ultimoCheckEm ? ` · Verificado em ${formatDateTimeBR(ultimoCheckEm)}` : ''}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 14 }}>
            <AppButton
              title={verificando ? 'Verificando...' : 'Verificar Atualizações Agora'}
              onPress={verificarAgora}
              loading={verificando}
              variant={temNovaVersao ? 'outline' : 'primary'}
              size="lg"
              icon={<RefreshCw size={16} color={temNovaVersao ? colors.primary : colors.onPrimary} />}
            />
          </View>
        </View>

        {/* Cartão da Nova Versão (quando disponível) */}
        {temNovaVersao && resultado ? (
          <View
            style={[
              styles.releaseCard,
              { backgroundColor: colors.card, borderColor: colors.primaryBorder },
              Shadows.card,
            ]}
          >
            <View style={styles.releaseTopRow}>
              <Text style={[styles.releaseHeading, { color: colors.primary }]}>
                {resultado.tituloRelease}
              </Text>
              {tamanhoApk ? (
                <View style={[styles.sizePill, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.sizePillText, TabularNums, { color: colors.primary }]}>
                    {tamanhoApk}
                  </Text>
                </View>
              ) : null}
            </View>

            {resultado.publicadoEm ? (
              <Text style={[styles.releaseDate, TabularNums, { color: colors.textMuted }]}>
                Publicada em {formatDateBR(resultado.publicadoEm)}
              </Text>
            ) : null}

            <Text style={[styles.notesLabel, { color: colors.textSecondary }]}>
              O que mudou nesta versão:
            </Text>
            <Text style={[styles.notesBody, { color: colors.text }]}>{resultado.notasRelease}</Text>

            <View
              style={[
                styles.backupHint,
                { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder },
              ]}
            >
              <Text style={[styles.backupHintText, { color: colors.warning }]}>
                Dica de cuidado: antes de instalar uma atualização por cima do aplicativo, salve uma
                Cópia de Segurança na aba Mais por garantia.
              </Text>
            </View>

            <View style={{ gap: 10, marginTop: 14 }}>
              <AppButton
                title="Baixar Nova Versão (APK Oficial)"
                onPress={() => abrirUrl(resultado.urlDownloadApk || resultado.urlRelease)}
                variant="primary"
                size="lg"
                icon={<Download size={17} color={colors.onPrimary} />}
              />

              <TouchableOpacity
                style={styles.secondaryLinkBtn}
                activeOpacity={0.75}
                onPress={() => abrirUrl(resultado.urlRelease)}
              >
                <Text style={[styles.secondaryLinkText, { color: colors.primary }]}>
                  Ver página oficial da versão
                </Text>
                <ExternalLink size={14} color={colors.primary} />
              </TouchableOpacity>
            </View>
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
                Procurar atualizações automaticamente
              </Text>
              <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                Consulta apenas o número da versão pública uma vez por dia quando houver internet,
                sem enviar nenhum dado seu.
              </Text>
            </View>
            <Switch
              value={autoCheck}
              onValueChange={toggleAutoCheck}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.allReleasesRow,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
          activeOpacity={0.75}
          onPress={() => abrirUrl(URL_RELEASES_OFICIAL)}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.allReleasesTitle, { color: colors.text }]}>
              Histórico de Versões Oficiais
            </Text>
            <Text style={[styles.allReleasesSub, { color: colors.textSecondary }]}>
              Confira todas as versões publicadas no GitHub Releases
            </Text>
          </View>
          <ExternalLink size={17} color={colors.textMuted} />
        </TouchableOpacity>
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
    fontSize: 12,
    lineHeight: 17,
  },
  releaseCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  releaseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  releaseHeading: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
  },
  sizePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  sizePillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  releaseDate: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  notesBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  backupHint: {
    marginTop: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 10,
  },
  backupHintText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  secondaryLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  secondaryLinkText: {
    fontSize: 13,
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
  allReleasesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  allReleasesTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 2,
  },
  allReleasesSub: {
    fontSize: 12,
    lineHeight: 17,
  },
});
