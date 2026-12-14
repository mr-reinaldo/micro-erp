import React, { useState, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository, type PontoFluxoDiario } from '@/repositories/caixa.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { VendaRepository, type IndicadoresVendasPeriodo } from '@/repositories/venda.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import type { LancamentoCaixa } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import {
  formatDateBR,
  getPeriodRangeISO,
  todayYMD,
  type FiltroPeriodo,
} from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { LoadingState } from '@/components/ui/loading-state';
import {
  AnimatedVerticalBar,
  FadeSlideIn,
  ScalePressable,
} from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { NotificationService } from '@/services/notification.service';
import { UpdateService } from '@/services/update.service';

function obterSaudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [periodo, setPeriodo] = useState<FiltroPeriodo>('HOJE');
  const [nomeOperador, setNomeOperador] = useState<string>('');

  const [saldoCaixa, setSaldoCaixa] = useState(0);
  const [totalEntradas, setTotalEntradas] = useState(0);
  const [totalSaidas, setTotalSaidas] = useState(0);
  const [indicadoresVendas, setIndicadoresVendas] = useState<IndicadoresVendasPeriodo>({
    quantidadeVendas: 0,
    faturamentoBrutoCentavos: 0,
    faturamentoLiquidoCentavos: 0,
    custoTotalCentavos: 0,
    lucroBrutoCentavos: 0,
  });
  const [qtdEstoqueCritico, setQtdEstoqueCritico] = useState(0);
  const [totalFiadoAberto, setTotalFiadoAberto] = useState(0);
  const [qtdReceberHoje, setQtdReceberHoje] = useState(0);
  const [qtdPagarHoje, setQtdPagarHoje] = useState(0);
  const [fluxoSeteDias, setFluxoSeteDias] = useState<PontoFluxoDiario[]>([]);
  const [ultimosLancamentos, setUltimosLancamentos] = useState<LancamentoCaixa[]>([]);
  const [qtdAlertasAtivos, setQtdAlertasAtivos] = useState(0);

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const produtoRepo = new ProdutoRepository(db);
      const vendaRepo = new VendaRepository(db);
      const contaReceberRepo = new ContaReceberRepository(db);
      const contaPagarRepo = new ContaPagarRepository(db);

      const { dataInicio, dataFim } = getPeriodRangeISO(periodo);
      const hoje = todayYMD();

      const [
        perfil,
        resumoCaixa,
        indVendas,
        contagemEstoque,
        extratoRecente,
        fluxo7d,
        resumoReceber,
        resumoPagar,
        alertasOperacionais,
      ] = await Promise.all([
        AppSettingsService.getAuthUser(),
        caixaRepo.obterResumoPeriodo(dataInicio, dataFim),
        vendaRepo.obterIndicadoresPeriodo(dataInicio, dataFim),
        produtoRepo.obterContagemEstoque(),
        caixaRepo.listar({ dataInicio, dataFim, limit: 4 }),
        caixaRepo.obterFluxoUltimosDias(7),
        contaReceberRepo.obterResumoAberto(hoje),
        contaPagarRepo.obterResumoAberto(hoje),
        NotificationService.coletarAlertasOperacionais(db),
      ]);

      setNomeOperador(perfil?.nomeFantasia || perfil?.nome || '');
      setSaldoCaixa(resumoCaixa.saldoLiquidoCentavos);
      setTotalEntradas(resumoCaixa.totalEntradasCentavos);
      setTotalSaidas(resumoCaixa.totalSaidasCentavos);
      setIndicadoresVendas(indVendas);
      setQtdEstoqueCritico(contagemEstoque.qtdCriticos + contagemEstoque.qtdZerados);
      setUltimosLancamentos(extratoRecente);
      setFluxoSeteDias(fluxo7d);
      setTotalFiadoAberto(resumoReceber.totalAbertoCentavos);
      setQtdReceberHoje(resumoReceber.qtdVencendoAteHoje);
      setQtdPagarHoje(resumoPagar.qtdVencendoAteHoje);
      setQtdAlertasAtivos(alertasOperacionais.length);

      UpdateService.verificarSilenciosamente24h().catch(() => {});
    } catch (err) {
      console.error('[Dashboard] Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, periodo]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      AppSettingsService.isOnboardingCompleted().then((completed) => {
        if (!completed && isMounted) {
          router.replace('/onboarding');
          return;
        }
        if (isMounted) {
          carregarDados();
        }
      });
      return () => {
        isMounted = false;
      };
    }, [carregarDados, router]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const saudacaoSubtitulo = nomeOperador || `${obterSaudacao()}`;

  const maxAbsFluxo = Math.max(
    1000,
    ...fluxoSeteDias.map((d) => Math.max(d.entradasCentavos, d.saidasCentavos, Math.abs(d.saldoDiaCentavos))),
  );

  if (loading) {
    return (
      <View style={[styles.rootContainer, { backgroundColor: colors.background }]}>
        <ScreenHeader showBrandLogo subtitle={saudacaoSubtitulo} />
        <LoadingState message="Carregando o resumo do seu dia..." />
      </View>
    );
  }

  return (
    <View style={[styles.rootContainer, { backgroundColor: colors.background }]}>
      <ScreenHeader
        showBrandLogo
        subtitle={saudacaoSubtitulo}
        noBorder
        rightElement={
          <ScalePressable
            activeScale={0.92}
            onPress={() => router.push('/notificacoes')}
            style={[
              styles.bellBtn,
              {
                backgroundColor: colors.card,
                borderColor: qtdAlertasAtivos > 0 ? colors.primaryBorder : colors.border,
              },
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={
              qtdAlertasAtivos > 0
                ? `Alertas e lembretes (${qtdAlertasAtivos} ativos)`
                : 'Alertas e lembretes'
            }
          >
            <AppIcon
              name="notificacoes"
              size={20}
              color={qtdAlertasAtivos > 0 ? colors.primary : colors.textSecondary}
              accent={colors.accent}
            />
            {qtdAlertasAtivos > 0 ? (
              <View style={[styles.bellBadge, { backgroundColor: colors.accent }]}>
                <Text style={styles.bellBadgeText}>
                  {qtdAlertasAtivos > 9 ? '9+' : String(qtdAlertasAtivos)}
                </Text>
              </View>
            ) : null}
          </ScalePressable>
        }
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: tabBottomInset + 24 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.periodRow}>
          <SelectInput
            compact
            leftIcon="vencimentos"
            value={periodo}
            options={[
              { label: 'Hoje', value: 'HOJE' },
              { label: 'Últimos 7 dias', value: '7D' },
              { label: 'Este mês', value: 'MES' },
              { label: 'Todo o período', value: 'TUDO' },
            ]}
            onSelect={(val) => setPeriodo(val as FiltroPeriodo)}
          />
        </View>

        {/* Card Principal de Saldo */}
        <FadeSlideIn delay={0} duration={220} distance={10} triggerKey={periodo}>
          <ScalePressable
            activeScale={0.985}
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.heroBackground,
                borderColor: colors.heroBorder,
              },
              Shadows.floating,
            ]}
            onPress={() => router.push('/caixa')}
          >
            <Text style={styles.heroLabel} numberOfLines={1}>
              Saldo em caixa
            </Text>

            <Text
              style={[
                styles.heroValue,
                TabularNums,
                saldoCaixa < 0 && { color: '#FDA4AF' },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {formatCentavosToBRL(saldoCaixa)}
            </Text>

            <View style={[styles.heroStatsBox, { backgroundColor: colors.heroSurface, borderColor: colors.heroBorder }]}>
              <View style={styles.heroStatCol}>
                <Text style={styles.heroStatLabel} numberOfLines={1}>Entradas</Text>
                <Text
                  style={[styles.heroStatValue, TabularNums, { color: '#86EFAC' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatCentavosToBRL(totalEntradas)}
                </Text>
              </View>

              <View style={[styles.heroStatDivider, { backgroundColor: colors.heroBorder }]} />

              <View style={styles.heroStatCol}>
                <Text style={styles.heroStatLabel} numberOfLines={1}>Saídas</Text>
                <Text
                  style={[styles.heroStatValue, TabularNums, { color: '#FDA4AF' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {formatCentavosToBRL(totalSaidas)}
                </Text>
              </View>
            </View>
          </ScalePressable>
        </FadeSlideIn>

        {/* Atalhos Rápidos do Dia a Dia */}
        <FadeSlideIn delay={25} duration={210} distance={8}>
          <View style={styles.quickActionsRow}>
            <ScalePressable
              containerStyle={styles.quickActionWrap}
              activeScale={0.96}
              style={[
                styles.quickActionBtn,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
              ]}
              onPress={() => router.push('/pdv')}
            >
              <AppIcon name="venda" size={16} color={colors.primary} accent={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.primary }]} numberOfLines={1}>
                Vender
              </Text>
            </ScalePressable>

            <ScalePressable
              containerStyle={styles.quickActionWrap}
              activeScale={0.96}
              style={[
                styles.quickActionBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              onPress={() => router.push('/caixa')}
            >
              <AppIcon name="livro-caixa" size={16} color={colors.primary} accent={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.text }]} numberOfLines={1}>
                Anotar Caixa
              </Text>
            </ScalePressable>

            <ScalePressable
              containerStyle={styles.quickActionWrap}
              activeScale={0.96}
              style={[
                styles.quickActionBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              onPress={() => router.push('/fiado')}
            >
              <AppIcon name="fiado" size={16} color={colors.primary} accent={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.text }]} numberOfLines={1}>
                Fiado
              </Text>
            </ScalePressable>
          </View>
        </FadeSlideIn>

        {/* Vendas e Lucro */}
        <FadeSlideIn delay={45} duration={220} distance={10} triggerKey={`kpi-${periodo}`}>
          <View style={styles.kpiGrid}>
            <ScalePressable
              containerStyle={styles.kpiCardWrap}
              activeScale={0.975}
              style={[
                styles.kpiCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
              onPress={() => router.push('/pdv')}
            >
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrap, { backgroundColor: colors.primarySoft }]}>
                  <AppIcon name="venda" size={16} color={colors.primary} accent={colors.accent} />
                </View>
                <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  Vendas
                </Text>
                <ChevronRight size={14} color={colors.textMuted} style={{ marginLeft: 'auto' }} />
              </View>
              <Text
                style={[styles.kpiValue, TabularNums, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                {formatCentavosToBRL(indicadoresVendas.faturamentoBrutoCentavos)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.textSecondary }]} numberOfLines={1}>
                {indicadoresVendas.quantidadeVendas.toLocaleString('pt-BR')}{' '}
                {indicadoresVendas.quantidadeVendas === 1 ? 'venda' : 'vendas'}
              </Text>
            </ScalePressable>

            <ScalePressable
              containerStyle={styles.kpiCardWrap}
              activeScale={0.975}
              style={[
                styles.kpiCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
              onPress={() => router.push('/caixa')}
            >
              <View style={styles.kpiHeader}>
                <View style={[styles.kpiIconWrap, { backgroundColor: colors.successSoft }]}>
                  <AppIcon name="painel" size={16} color={colors.success} accent={colors.accent} />
                </View>
                <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  Lucro
                </Text>
                <ChevronRight size={14} color={colors.textMuted} style={{ marginLeft: 'auto' }} />
              </View>
              <Text
                style={[
                  styles.kpiValue,
                  TabularNums,
                  { color: indicadoresVendas.lucroBrutoCentavos >= 0 ? colors.success : colors.danger },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                {formatCentavosToBRL(indicadoresVendas.lucroBrutoCentavos)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.textSecondary }]} numberOfLines={1}>
                Livre de custos e taxas
              </Text>
            </ScalePressable>
          </View>
        </FadeSlideIn>

        {/* Alertas Harmonizados */}
        <FadeSlideIn delay={90} duration={220} distance={8}>
          <View style={styles.alertsRow}>
            <ScalePressable
              containerStyle={styles.alertPillWrap}
              activeScale={0.97}
              style={[
                styles.alertPillCard,
                {
                  backgroundColor: qtdEstoqueCritico > 0 ? colors.warningSoft : colors.card,
                  borderColor: qtdEstoqueCritico > 0 ? colors.warningBorder : colors.border,
                },
              ]}
              onPress={() => router.push('/estoque')}
            >
              <AppIcon
                name={qtdEstoqueCritico > 0 ? 'estoque-critico' : 'confirmar'}
                size={16}
                color={qtdEstoqueCritico > 0 ? colors.warning : colors.success}
                accent={qtdEstoqueCritico > 0 ? colors.warning : colors.success}
              />
              <Text
                style={[
                  styles.alertPillText,
                  { color: qtdEstoqueCritico > 0 ? colors.warning : colors.textSecondary },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {qtdEstoqueCritico > 0
                  ? `${qtdEstoqueCritico} ${qtdEstoqueCritico === 1 ? 'item baixo' : 'itens baixos'}`
                  : 'Estoque em dia'}
              </Text>
            </ScalePressable>

            <ScalePressable
              containerStyle={styles.alertPillWrap}
              activeScale={0.97}
              style={[
                styles.alertPillCard,
                {
                  backgroundColor: qtdPagarHoje > 0 ? colors.dangerSoft : colors.card,
                  borderColor: qtdPagarHoje > 0 ? colors.dangerBorder : colors.border,
                },
              ]}
              onPress={() => router.push('/contas-pagar')}
            >
              <AppIcon
                name="vencimentos"
                size={16}
                color={qtdPagarHoje > 0 ? colors.danger : colors.textSecondary}
                accent={colors.accent}
              />
              <Text
                style={[
                  styles.alertPillText,
                  { color: qtdPagarHoje > 0 ? colors.danger : colors.textSecondary },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {qtdPagarHoje > 0
                  ? `${qtdPagarHoje} ${qtdPagarHoje === 1 ? 'conta hoje' : 'contas hoje'}`
                  : 'Contas em dia'}
              </Text>
            </ScalePressable>
          </View>

          {totalFiadoAberto > 0 || qtdReceberHoje > 0 ? (
            <ScalePressable
              activeScale={0.98}
              style={[
                styles.fiadoAlertPill,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}
              onPress={() => router.push('/fiado')}
            >
              <AppIcon name="fiado" size={16} color={colors.warning} accent={colors.accent} />
              <Text
                style={[styles.alertPillText, { color: colors.warning }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {qtdReceberHoje > 0
                  ? `Fiado a receber: ${formatCentavosToBRL(totalFiadoAberto)} (${qtdReceberHoje} vencendo hoje)`
                  : `Fiado em aberto: ${formatCentavosToBRL(totalFiadoAberto)}`}
              </Text>
              <ChevronRight size={15} color={colors.warning} />
            </ScalePressable>
          ) : null}
        </FadeSlideIn>

        {/* Gráfico Visual dos Últimos 7 Dias */}
        <FadeSlideIn delay={130} duration={240} distance={10}>
          <View
            style={[
              styles.chartCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            <View style={styles.chartHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Últimos 7 dias</Text>
              <Text style={[styles.chartLegend, { color: colors.textSecondary }]}>Saldo diário</Text>
            </View>

            <View style={styles.barsRow}>
              {fluxoSeteDias.map((ponto, idx) => {
                const isHoje = idx === fluxoSeteDias.length - 1;
                const absVal = Math.abs(ponto.saldoDiaCentavos);
                const ratio = absVal === 0 ? 0.08 : Math.max(0.10, Math.min(1, absVal / maxAbsFluxo));
                const barHeight = Math.round(ratio * 74);

                const barColor =
                  ponto.saldoDiaCentavos < 0
                    ? colors.danger
                    : ponto.saldoDiaCentavos > 0
                    ? isHoje
                      ? colors.primary
                      : colors.success
                    : isHoje
                    ? colors.primaryBorder
                    : colors.borderStrong;

                return (
                  <View key={ponto.dataYMD} style={styles.barCol}>
                    <View style={styles.barTrack}>
                      <AnimatedVerticalBar
                        targetHeight={barHeight}
                        backgroundColor={barColor}
                        delay={120 + idx * 38}
                        style={styles.barFill}
                      />
                    </View>
                    <Text
                      style={[
                        styles.barLabel,
                        {
                          color: isHoje ? colors.primary : colors.textMuted,
                          fontWeight: isHoje ? '800' : '600',
                        },
                      ]}
                    >
                      {ponto.labelDia}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </FadeSlideIn>

        {/* Últimas Movimentações */}
        <View style={styles.recentSectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Últimas entradas e saídas</Text>
          <TouchableOpacity
            style={styles.seeAllBtn}
            activeOpacity={0.7}
            onPress={() => router.push('/caixa')}
          >
            <Text style={[styles.seeAllText, { color: colors.primary }]}>Ver Caixa</Text>
            <ChevronRight size={15} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {ultimosLancamentos.length === 0 ? (
          <View
            style={[
              styles.emptyRecentCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyRecentIcon, { backgroundColor: colors.primarySoft }]}>
              <AppIcon name="livro-caixa" size={22} color={colors.primary} accent={colors.accent} />
            </View>
            <Text style={[styles.emptyRecentTitle, { color: colors.text }]}>
              Ainda não há entradas ou saídas neste período
            </Text>
            <Text style={[styles.emptyRecentText, { color: colors.textSecondary }]}>
              Tudo o que você vender ou anotar no Caixa aparece automaticamente aqui.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.recentGroup,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            {ultimosLancamentos.map((item, index) => {
              const isEntrada = item.tipo === 'ENTRADA';
              const isLast = index === ultimosLancamentos.length - 1;

              return (
                <View key={item.id}>
                  <View style={styles.recentRow}>
                    <View
                      style={[
                        styles.recentIconBox,
                        { backgroundColor: isEntrada ? colors.successSoft : colors.dangerSoft },
                      ]}
                    >
                      <AppIcon
                        name={isEntrada ? 'entrada' : 'saida'}
                        size={17}
                        color={isEntrada ? colors.success : colors.danger}
                        accent={isEntrada ? colors.success : colors.danger}
                        strokeWidth={2.2}
                      />
                    </View>

                    <View style={styles.recentInfo}>
                      <Text style={[styles.recentDesc, { color: colors.text }]} numberOfLines={1}>
                        {item.descricao}
                      </Text>
                      <Text style={[styles.recentDate, { color: colors.textSecondary }]}>
                        {formatDateBR(item.dataLancamento)}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.recentAmount,
                        TabularNums,
                        { color: isEntrada ? colors.success : colors.danger },
                      ]}
                      numberOfLines={1}
                    >
                      {isEntrada ? '+' : '−'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                    </Text>
                  </View>
                  {!isLast ? (
                    <View style={[styles.recentDivider, { backgroundColor: colors.border }]} />
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  periodRow: {
    marginBottom: 10,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  quickActionWrap: {
    flex: 1,
  },
  quickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 8,
    gap: 6,
  },
  quickActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 18,
    marginBottom: 12,
  },
  heroLabel: {
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.78)',
    fontWeight: '600',
  },
  heroValue: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 4,
    marginBottom: 14,
    letterSpacing: -0.6,
  },
  heroStatsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  heroStatCol: {
    flex: 1,
  },
  heroStatLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.74)',
    fontWeight: '600',
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  heroStatDivider: {
    width: 1,
    height: 26,
    marginHorizontal: 12,
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  kpiCardWrap: {
    flex: 1,
  },
  kpiCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 13,
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  kpiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 2,
  },
  kpiSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  alertsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  fiadoAlertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    marginTop: -4,
    marginBottom: 14,
  },
  alertPillWrap: {
    flex: 1,
  },
  alertPillCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  alertPillText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  chartCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
    marginBottom: 18,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  chartLegend: {
    fontSize: 11,
    fontWeight: '600',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 96,
    gap: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barTrack: {
    height: 74,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '78%',
    maxWidth: 28,
    borderRadius: 8,
  },
  barLabel: {
    fontSize: 11,
    marginTop: 6,
  },
  recentSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyRecentCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  emptyRecentIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyRecentTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyRecentText: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  recentGroup: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  recentIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentInfo: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 8,
  },
  recentDesc: {
    fontSize: 14,
    fontWeight: '600',
  },
  recentDate: {
    fontSize: 12,
    marginTop: 2,
  },
  recentAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  recentDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
