import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useDatabase } from '@/database';
import {
  NOMES_MESES_PT,
  RelatorioMeiRepository,
  type ResumoAnualMeiDasn,
} from '@/repositories/relatorio-mei.repository';
import { formatCentavosToBRL } from '@/utils/currency';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppButton } from '@/components/ui/app-button';
import { LoadingState } from '@/components/ui/loading-state';
import { FadeSlideIn } from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { FileExportService } from '@/services/file-export.service';

export default function ResumoMeiScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const anoCorrente = new Date().getFullYear();
  const [anosDisponiveis, setAnosDisponiveis] = useState<number[]>([anoCorrente]);
  const [anoSelecionado, setAnoSelecionado] = useState<number>(anoCorrente);
  const [mesInicioAtividade, setMesInicioAtividade] = useState<number>(1);
  const [resumo, setResumo] = useState<ResumoAnualMeiDasn | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [filtroAberto, setFiltroAberto] = useState<'ANO' | 'MES' | null>(null);
  const [mostrarMesesSemVendas, setMostrarMesesSemVendas] = useState(false);
  const [barraAnim] = useState(() => new Animated.Value(2));

  const carregarDados = useCallback(async () => {
    try {
      const repo = new RelatorioMeiRepository(db);
      const [anos, dados] = await Promise.all([
        repo.listarAnosDisponiveis(),
        repo.obterResumoAnualDasn(anoSelecionado, mesInicioAtividade),
      ]);
      setAnosDisponiveis(anos);
      setResumo(dados);
    } catch (err) {
      console.error('[ResumoMEI] Erro ao consolidar resumo anual:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, anoSelecionado, mesInicioAtividade]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados]),
  );

  const gerarPdfMei = async () => {
    if (!resumo) return;
    try {
      setGerandoPdf(true);
      const estab = await AppSettingsService.getAuthUser();
      const html = FileExportService.gerarHtmlRelatorioMei({
        estabelecimento: estab,
        resumo,
      });

      await FileExportService.gerarECompartilharPdf({
        nomeArquivo: `Declaracao_MEI_${resumo.ano}.pdf`,
        html,
        tituloDialogo: `Resumo Anual MEI ${resumo.ano}`,
      });
    } catch (err: any) {
      Alert.alert('Erro ao gerar PDF', err.message ?? String(err));
    } finally {
      setGerandoPdf(false);
    }
  };

  const compartilharTexto = async () => {
    if (!resumo) return;
    try {
      const linhasMeses = resumo.meses
        .filter((m) => m.totalBrutoCentavos > 0)
        .map(
          (m) =>
            `• ${m.nomeMes}: ${formatCentavosToBRL(m.totalBrutoCentavos)} (Prod: ${formatCentavosToBRL(m.comercioCentavos)} | Serv: ${formatCentavosToBRL(m.servicosCentavos)})`,
        )
        .join('\n');

      const msg = [
        `*RESUMO ANUAL DO MEI (${resumo.ano})*`,
        `---------------------------------`,
        `1. Venda de Produtos (Comércio): ${formatCentavosToBRL(resumo.receitaComercioCentavos)}`,
        `2. Prestação de Serviços: ${formatCentavosToBRL(resumo.receitaServicosCentavos)}`,
        `*Total Faturado no Ano:* ${formatCentavosToBRL(resumo.receitaBrutaTotalCentavos)}`,
        `Limite MEI considerado: ${formatCentavosToBRL(resumo.limiteAnualCentavos)} (${resumo.percentualLimiteUsado.toLocaleString('pt-BR')}%)`,
        `---------------------------------`,
        linhasMeses || 'Nenhuma venda concluída neste ano.',
      ].join('\n');

      await Share.share({ message: msg });
    } catch (err: any) {
      Alert.alert('Erro ao compartilhar', err.message ?? String(err));
    }
  };

  const corBarra = resumo?.ultrapassouLimite
    ? '#FDA4AF'
    : resumo?.alertaProximoLimite
    ? '#FCD34D'
    : '#34D399';

  const larguraBarraPct = resumo ? Math.min(100, Math.max(2, resumo.percentualLimiteUsado)) : 2;

  useEffect(() => {
    Animated.timing(barraAnim, {
      toValue: larguraBarraPct,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [barraAnim, larguraBarraPct]);

  const barraWidth = barraAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const temMesComVenda = resumo ? resumo.meses.some((m) => m.totalBrutoCentavos > 0) : false;
  const temMesSemVenda = resumo ? resumo.meses.some((m) => m.totalBrutoCentavos === 0) : false;
  const mesesVisiveis = resumo
    ? temMesComVenda && !mostrarMesesSemVendas
      ? resumo.meses.filter((m) => m.totalBrutoCentavos > 0)
      : resumo.meses
    : [];
  const mediaMensalSugeridaCentavos = resumo
    ? Math.round(resumo.limiteAnualCentavos / Math.max(1, resumo.mesesAtivosNoAno))
    : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Declaração do MEI"
        onBack={() => router.back()}
        actionLabel={gerandoPdf ? 'Gerando...' : 'PDF'}
        actionIcon="auditoria"
        onAction={gerarPdfMei}
        noBorder
      />

      {loading || !resumo ? (
        <LoadingState message="Somando suas vendas do ano..." />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 28 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                carregarDados();
              }}
              tintColor={colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Seletores de Ano e Mês de Abertura */}
          <View style={styles.filtersWrap}>
            <View style={filtroAberto === 'ANO' ? styles.filterExpanded : styles.filterAnoCol}>
              <SelectInput
                compact
                leftIcon="vencimentos"
                value={anoSelecionado}
                isOpen={filtroAberto === 'ANO'}
                onOpenChange={(open) => setFiltroAberto(open ? 'ANO' : null)}
                options={anosDisponiveis.map((a) => ({
                  label: `Ano ${a}`,
                  value: a,
                }))}
                onSelect={(v) => setAnoSelecionado(Number(v))}
              />
            </View>
            <View style={filtroAberto === 'MES' ? styles.filterExpanded : styles.filterMesCol}>
              <SelectInput
                compact
                leftIcon="painel"
                value={mesInicioAtividade}
                isOpen={filtroAberto === 'MES'}
                onOpenChange={(open) => setFiltroAberto(open ? 'MES' : null)}
                options={[
                  {
                    label: 'Ano todo',
                    value: 1,
                    subtitle: 'Teto cheio de R$ 81.000,00 (12 meses)',
                  },
                  ...NOMES_MESES_PT.slice(1).map((nome, idx) => ({
                    label: `Desde ${nome}`,
                    value: idx + 2,
                    subtitle: `Teto proporcional (${11 - idx} ${11 - idx === 1 ? 'mês' : 'meses'})`,
                  })),
                ]}
                onSelect={(v) => setMesInicioAtividade(Number(v))}
              />
            </View>
          </View>

          {/* Hero: Termômetro do Teto Anual do MEI */}
          <FadeSlideIn delay={20} distance={10}>
            <View
              style={[
                styles.heroCard,
                { backgroundColor: colors.heroBackground, borderColor: colors.heroBorder },
                Shadows.floating,
              ]}
            >
              <View style={styles.heroTopRow}>
                <Text style={styles.heroLabel}>Total Faturado em {resumo.ano}</Text>
                <View style={[styles.heroBadge, { backgroundColor: colors.heroSurface }]}>
                  <Text style={[styles.heroBadgeText, TabularNums]}>
                    {resumo.percentualLimiteUsado.toLocaleString('pt-BR')}% do teto
                  </Text>
                </View>
              </View>

              <Text
                style={[styles.heroValue, TabularNums]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {formatCentavosToBRL(resumo.receitaBrutaTotalCentavos)}
              </Text>

              <View style={styles.progressTrack}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: barraWidth,
                      backgroundColor: corBarra,
                    },
                  ]}
                />
              </View>

              <Text style={[styles.heroSubInfo, TabularNums]}>
                {resumo.ultrapassouLimite
                  ? `Passou ${formatCentavosToBRL(resumo.excedenteLimiteCentavos)} do limite de ${formatCentavosToBRL(resumo.limiteAnualCentavos)} — procure um contador.`
                  : resumo.alertaProximoLimite
                  ? `Atenção: faltam apenas ${formatCentavosToBRL(resumo.restanteLimiteCentavos)} para atingir o limite de ${formatCentavosToBRL(resumo.limiteAnualCentavos)}.`
                  : `Ainda pode faturar ${formatCentavosToBRL(resumo.restanteLimiteCentavos)} dentro do teto de ${formatCentavosToBRL(resumo.limiteAnualCentavos)}.`}
              </Text>
              <Text style={[styles.heroAvgInfo, TabularNums]}>
                Média mensal sugerida: {formatCentavosToBRL(mediaMensalSugeridaCentavos)}/mês
              </Text>
            </View>
          </FadeSlideIn>

          {/* Os 2 Campos Exatos da DASN-SIMEI */}
          <FadeSlideIn delay={60} distance={10}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Campos da Declaração (DASN-SIMEI)
            </Text>

            <View style={styles.dasnGrid}>
              <View
                style={[
                  styles.dasnCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={[styles.dasnIconBox, { backgroundColor: colors.primarySoft }]}>
                  <AppIcon name="produtos" size={18} color={colors.primary} accent={colors.accent} />
                </View>
                <Text style={[styles.dasnTitle, { color: colors.textSecondary }]} numberOfLines={1}>
                  1. Comércio (Produtos)
                </Text>
                <Text
                  style={[styles.dasnAmount, TabularNums, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.68}
                >
                  {formatCentavosToBRL(resumo.receitaComercioCentavos)}
                </Text>
              </View>

              <View
                style={[
                  styles.dasnCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={[styles.dasnIconBox, { backgroundColor: colors.successSoft }]}>
                  <AppIcon name="servicos" size={18} color={colors.success} accent={colors.accent} />
                </View>
                <Text style={[styles.dasnTitle, { color: colors.textSecondary }]} numberOfLines={1}>
                  2. Serviços
                </Text>
                <Text
                  style={[styles.dasnAmount, TabularNums, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.68}
                >
                  {formatCentavosToBRL(resumo.receitaServicosCentavos)}
                </Text>
              </View>
            </View>
          </FadeSlideIn>

          {/* Resumo Auxiliar: Gastos Anotados e Lucro */}
          <FadeSlideIn delay={95} distance={10}>
            <View
              style={[
                styles.extraSummaryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
            >
              <View style={styles.extraCol}>
                <Text style={[styles.extraLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  Vendas
                </Text>
                <Text
                  style={[styles.extraValue, TabularNums, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {resumo.quantidadeVendasConcluidas.toLocaleString('pt-BR')}
                </Text>
              </View>
              <View style={[styles.extraDivider, { backgroundColor: colors.border }]} />
              <View style={styles.extraCol}>
                <Text style={[styles.extraLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  Saídas Caixa
                </Text>
                <Text
                  style={[styles.extraValue, TabularNums, { color: colors.danger }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {formatCentavosToBRL(resumo.despesasSaidasCaixaCentavos)}
                </Text>
              </View>
              <View style={[styles.extraDivider, { backgroundColor: colors.border }]} />
              <View style={styles.extraCol}>
                <Text style={[styles.extraLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  Lucro Vendas
                </Text>
                <Text
                  style={[styles.extraValue, TabularNums, { color: colors.success }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {formatCentavosToBRL(resumo.lucroLiquidoEstimadoCentavos)}
                </Text>
              </View>
            </View>
          </FadeSlideIn>

          {/* Tabela Mês a Mês (Relatório Mensal das Receitas Brutas) */}
          <FadeSlideIn delay={130} distance={10}>
            <View style={styles.monthsSectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                Resumo Mês a Mês ({resumo.ano})
              </Text>
              {temMesComVenda && temMesSemVenda ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => setMostrarMesesSemVendas((v) => !v)}
                >
                  <Text style={[styles.toggleMesesText, { color: colors.primary }]}>
                    {mostrarMesesSemVendas ? 'Ocultar zerados' : 'Mostrar meses sem vendas'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View
              style={[
                styles.monthsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
            >
              {mesesVisiveis.map((m, idx) => {
                const isLast = idx === mesesVisiveis.length - 1;
                const temMov = m.totalBrutoCentavos > 0;
                return (
                  <View
                    key={m.mes}
                    style={[
                      styles.monthRow,
                      !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.monthName,
                          { color: temMov ? colors.text : colors.textMuted },
                        ]}
                      >
                        {m.nomeMes}
                      </Text>
                      <Text style={[styles.monthBreakdown, TabularNums, { color: colors.textSecondary }]}>
                        {temMov
                          ? `Prod: ${formatCentavosToBRL(m.comercioCentavos)} · Serv: ${formatCentavosToBRL(m.servicosCentavos)}`
                          : 'Sem vendas anotadas'}
                      </Text>
                    </View>

                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={[
                          styles.monthTotal,
                          TabularNums,
                          { color: temMov ? colors.primary : colors.textMuted },
                        ]}
                      >
                        {formatCentavosToBRL(m.totalBrutoCentavos)}
                      </Text>
                      {m.qtdRegistros > 0 ? (
                        <Text style={[styles.monthCount, TabularNums, { color: colors.textSecondary }]}>
                          {m.qtdRegistros} {m.qtdRegistros === 1 ? 'venda' : 'vendas'}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </FadeSlideIn>

          {/* Botão secundário para enviar por texto (WhatsApp / Contador) */}
          <View style={styles.bottomActions}>
            <AppButton
              title="Compartilhar Resumo"
              onPress={compartilharTexto}
              variant="outline"
              size="lg"
              icon={<Share2 size={16} color={colors.primary} />}
            />

            <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
              Estimativa auxiliar baseada apenas nas vendas lançadas no app. Não substitui um contador nem transmite declaração oficial à Receita Federal; inclua notas emitidas por fora e confira as regras vigentes ao declarar no Portal do Empreendedor.
            </Text>
          </View>
        </ScrollView>
      )}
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
  },
  filtersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  filterAnoCol: {
    flex: 1,
    minWidth: '38%',
  },
  filterMesCol: {
    flex: 1.3,
    minWidth: '48%',
  },
  filterExpanded: {
    width: '100%',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 20,
    marginBottom: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '600',
  },
  heroBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  heroValue: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 4,
    marginBottom: 12,
  },
  progressTrack: {
    height: 10,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  heroSubInfo: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  heroAvgInfo: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 6,
  },
  monthsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  toggleMesesText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  sectionSub: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  dasnGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  dasnCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  dasnIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  dasnStep: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  dasnTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  dasnAmount: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 6,
  },
  dasnHint: {
    fontSize: 11,
    marginTop: 3,
  },
  extraSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginBottom: 18,
  },
  extraCol: {
    flex: 1,
    alignItems: 'center',
  },
  extraDivider: {
    width: 1,
    height: 28,
  },
  extraLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  extraValue: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  monthsCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 6,
    marginBottom: 16,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
    gap: 10,
  },
  monthName: {
    fontSize: 14,
    fontWeight: '800',
  },
  monthBreakdown: {
    fontSize: 11,
    marginTop: 2,
  },
  monthTotal: {
    fontSize: 14,
    fontWeight: '800',
  },
  monthCount: {
    fontSize: 11,
    marginTop: 2,
  },
  bottomActions: {
    gap: 12,
    marginTop: 4,
  },
  disclaimer: {
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});
