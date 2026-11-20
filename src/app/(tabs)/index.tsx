import React, { useState, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  useColorScheme,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  AlertTriangle,
  Receipt,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Clock,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import type { LancamentoCaixa } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR } from '@/utils/date';
import { Logo } from '@/components/brand/Logo';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { LoadingState } from '@/components/ui/loading-state';

export default function DashboardScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saldoCaixa, setSaldoCaixa] = useState(0);
  const [totalEntradas, setTotalEntradas] = useState(0);
  const [totalSaidas, setTotalSaidas] = useState(0);
  const [qtdEstoqueCritico, setQtdEstoqueCritico] = useState(0);
  const [qtdVendasHoje, setQtdVendasHoje] = useState(0);
  const [ultimosLancamentos, setUltimosLancamentos] = useState<LancamentoCaixa[]>([]);

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const produtoRepo = new ProdutoRepository(db);
      const vendaRepo = new VendaRepository(db);

      const [resumoCaixa, criticos, vendas, extratoRecente] = await Promise.all([
        caixaRepo.obterResumoPeriodo(),
        produtoRepo.listarEstoqueCritico(),
        vendaRepo.listar({ limit: 50 }),
        caixaRepo.listar({ limit: 4 }),
      ]);

      setSaldoCaixa(resumoCaixa.saldoLiquidoCentavos);
      setTotalEntradas(resumoCaixa.totalEntradasCentavos);
      setTotalSaidas(resumoCaixa.totalSaidasCentavos);
      setQtdEstoqueCritico(criticos.length);
      setQtdVendasHoje(vendas.length);
      setUltimosLancamentos(extratoRecente);
    } catch (err) {
      console.error('[Dashboard] Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados])
  );

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  if (loading) {
    return (
      <View style={[styles.rootContainer, { backgroundColor: colors.background, paddingTop: topInset }]}>
        <LoadingState message="Carregando indicadores do balcão..." />
      </View>
    );
  }

  return (
    <View style={[styles.rootContainer, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Header Fixo da Marca: Protege a barra de notificação para o scroll nunca cobri-la */}
      <View style={[styles.fixedHeader, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <View style={styles.headerTopRow}>
          <Logo variant="horizontal" mode={scheme === 'dark' ? 'dark' : 'light'} height={28} />
          <View style={[styles.badgeOffline, { backgroundColor: scheme === 'dark' ? '#0F383D' : '#E6F4F1' }]}>
            <ShieldCheck size={14} color={colors.primary} />
            <Text style={[styles.badgeOfflineText, { color: colors.primary }]}>100% Offline</Text>
          </View>
        </View>
        <Text style={[styles.welcomeText, { color: colors.textSecondary }]}>
          Painel de Vendas e Caixa
        </Text>
      </View>

      {/* Conteúdo rolável contido abaixo da notification bar */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Card: Saldo do Período em Destaque (Design inspirado em docs/ideias) */}
        <TouchableOpacity
          style={[
            styles.heroCard,
            { backgroundColor: scheme === 'dark' ? '#0A2A30' : colors.primary },
            Shadows.card,
          ]}
          activeOpacity={0.85}
          onPress={() => router.push('/caixa')}
        >
          <Text style={styles.heroLabel}>Saldo Líquido em Caixa</Text>
          <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatCentavosToBRL(saldoCaixa)}
          </Text>

          <View style={styles.heroFooter}>
            <View style={styles.heroFooterItem}>
              <Text style={styles.heroSubLabel}>Entradas</Text>
              <Text style={styles.heroSubValue} numberOfLines={1}>
                {formatCentavosToBRL(totalEntradas)}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroFooterItem}>
              <Text style={styles.heroSubLabel}>Saídas</Text>
              <Text style={styles.heroSubValue} numberOfLines={1}>
                {formatCentavosToBRL(totalSaidas)}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Grid de Cards de Indicadores Rápidos (Contextuais e Clicáveis) */}
        <View style={styles.grid}>
          {/* Card Operações/Vendas */}
          <TouchableOpacity
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
            activeOpacity={0.75}
            onPress={() => router.push('/pdv')}
          >
            <View style={styles.cardHeader}>
              <View style={[styles.iconCircle, { backgroundColor: '#E0F2FE' }]}>
                <Receipt size={18} color="#0284C7" strokeWidth={2.2} />
              </View>
              <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Vendas</Text>
            </View>
            <Text style={[styles.cardValue, { color: colors.text }]}>{qtdVendasHoje}</Text>
            <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
              Realizadas no PDV
            </Text>
          </TouchableOpacity>

          {/* Card Estoque Crítico */}
          <TouchableOpacity
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
            activeOpacity={0.75}
            onPress={() => router.push('/estoque')}
          >
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: qtdEstoqueCritico > 0 ? '#FEF3C7' : '#F1F5F9' },
                ]}
              >
                <AlertTriangle
                  size={18}
                  color={qtdEstoqueCritico > 0 ? '#D97706' : colors.textSecondary}
                  strokeWidth={2.2}
                />
              </View>
              <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Estoque Baixo</Text>
            </View>
            <Text
              style={[
                styles.cardValue,
                { color: qtdEstoqueCritico > 0 ? colors.warning : colors.text },
              ]}
            >
              {qtdEstoqueCritico}
            </Text>
            <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
              {qtdEstoqueCritico > 0 ? 'Abaixo do mínimo' : 'Estoque regular'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Últimas Movimentações (Inspirado em docs/ideias/image1.png) */}
        <View style={styles.recentSectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Movimentações Recentes</Text>
          <TouchableOpacity
            style={styles.seeAllBtn}
            activeOpacity={0.7}
            onPress={() => router.push('/caixa')}
          >
            <Text style={[styles.seeAllText, { color: colors.primary }]}>Ver Livro-Caixa</Text>
            <ChevronRight size={14} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {ultimosLancamentos.length === 0 ? (
          <View style={[styles.emptyRecentCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Clock size={24} color={colors.textSecondary} />
            <Text style={[styles.emptyRecentText, { color: colors.textSecondary }]}>
              Nenhuma movimentação registrada hoje no caixa.
            </Text>
          </View>
        ) : (
          <View style={[styles.recentGroup, { backgroundColor: colors.card, borderColor: colors.border }, Shadows.card]}>
            {ultimosLancamentos.map((item, index) => {
              const isEntrada = item.tipo === 'ENTRADA';
              const isLast = index === ultimosLancamentos.length - 1;

              return (
                <View key={item.id}>
                  <View style={styles.recentRow}>
                    <View
                      style={[
                        styles.recentIconBox,
                        { backgroundColor: isEntrada ? '#DCFCE7' : '#FEE2E2' },
                      ]}
                    >
                      {isEntrada ? (
                        <ArrowDownLeft size={16} color="#16A34A" strokeWidth={2.2} />
                      ) : (
                        <ArrowUpRight size={16} color="#DC2626" strokeWidth={2.2} />
                      )}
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
                        { color: isEntrada ? colors.success : colors.danger },
                      ]}
                      numberOfLines={1}
                    >
                      {isEntrada ? '+' : '-'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                    </Text>
                  </View>
                  {!isLast ? <View style={[styles.recentDivider, { backgroundColor: colors.border }]} /> : null}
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
  fixedHeader: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  badgeOffline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgeOfflineText: {
    fontSize: 12,
    fontWeight: '700',
  },
  welcomeText: {
    fontSize: 13,
    fontWeight: '500',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 36,
  },
  heroCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  heroLabel: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.82)',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    marginVertical: 8,
    letterSpacing: -0.5,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.25)',
  },
  heroFooterItem: {
    flex: 1,
  },
  heroDivider: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    marginHorizontal: 16,
  },
  heroSubLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.75)',
    marginBottom: 2,
  },
  heroSubValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  grid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardSubtext: {
    fontSize: 11,
  },
  recentSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyRecentCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  emptyRecentText: {
    fontSize: 13,
    textAlign: 'center',
  },
  recentGroup: {
    borderRadius: 16,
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
    width: 34,
    height: 34,
    borderRadius: 17,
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
    fontWeight: '700',
  },
  recentDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 60,
  },
});
