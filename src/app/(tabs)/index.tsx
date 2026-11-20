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
  ShoppingCart,
  Boxes,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import { formatCentavosToBRL } from '@/utils/currency';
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

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const produtoRepo = new ProdutoRepository(db);
      const vendaRepo = new VendaRepository(db);

      const [resumoCaixa, criticos, vendas] = await Promise.all([
        caixaRepo.obterResumoPeriodo(),
        produtoRepo.listarEstoqueCritico(),
        vendaRepo.listar({ limit: 50 }),
      ]);

      setSaldoCaixa(resumoCaixa.saldoLiquidoCentavos);
      setTotalEntradas(resumoCaixa.totalEntradasCentavos);
      setTotalSaidas(resumoCaixa.totalSaidasCentavos);
      setQtdEstoqueCritico(criticos.length);
      setQtdVendasHoje(vendas.length);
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
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset }]}>
        <LoadingState message="Carregando indicadores do balcão..." />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8 }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header com Logo oficial e badge de segurança offline */}
      <View style={styles.sectionHeader}>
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

      {/* Hero Card: Saldo do Período em Destaque (Design inspirado em docs/ideias) */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: scheme === 'dark' ? '#0A2A30' : colors.primary },
          Shadows.card,
        ]}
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
      </View>

      {/* Grid de Cards de Indicadores Rápidos */}
      <View style={styles.grid}>
        {/* Card Operações/Vendas */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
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
        </View>

        {/* Card Estoque Crítico */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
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
        </View>
      </View>

      {/* Ações Rápidas sem duplicidade */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Ações do Balcão</Text>
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary }, Shadows.button]}
          activeOpacity={0.75}
          onPress={() => router.push('/pdv')}
        >
          <ShoppingCart size={20} color="#FFFFFF" strokeWidth={2.2} />
          <Text style={styles.actionBtnText}>Abrir PDV / Nova Venda</Text>
          <ArrowRight size={18} color="#FFFFFF" style={styles.actionArrow} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtnSecondary,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.button,
          ]}
          activeOpacity={0.75}
          onPress={() => router.push('/estoque')}
        >
          <Boxes size={20} color={colors.primary} strokeWidth={2.2} />
          <Text style={[styles.actionBtnSecondaryText, { color: colors.text }]}>
            Catálogo & Estoque
          </Text>
          <ArrowRight size={18} color={colors.textSecondary} style={styles.actionArrow} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 36,
  },
  sectionHeader: {
    marginBottom: 16,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  actionsContainer: {
    gap: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 12,
  },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionBtnSecondaryText: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 12,
  },
  actionArrow: {
    marginLeft: 'auto',
  },
});
