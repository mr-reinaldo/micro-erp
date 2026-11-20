import React, { useState, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  TrendingUp,
  Wallet,
  AlertTriangle,
  Receipt,
  PlusCircle,
  PackagePlus,
  ArrowRight,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import { formatCentavosToBRL } from '@/utils/currency';
import { Logo } from '@/components/brand/Logo';
import { Colors } from '@/constants/theme';

export default function DashboardScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saldoCaixa, setSaldoCaixa] = useState(0);
  const [totalEntradas, setTotalEntradas] = useState(0);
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
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Carregando indicadores...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }>
      {/* Header Resumo */}
      <View style={styles.sectionHeader}>
        <View style={styles.headerTopRow}>
          <Logo variant="horizontal" mode={scheme === 'dark' ? 'dark' : 'light'} height={30} />
        </View>
        <Text style={[styles.welcomeText, { color: colors.textSecondary }]}>
          Painel de Indicadores & Balcão
        </Text>
      </View>

      {/* Grid de Cards de Indicadores */}
      <View style={styles.grid}>
        {/* Card Saldo Caixa */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#E0F2FE' }]}>
              <Wallet size={20} color="#0284C7" />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Saldo em Caixa</Text>
          </View>
          <Text style={[styles.cardValue, { color: colors.text }]}>
            {formatCentavosToBRL(saldoCaixa)}
          </Text>
          <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
            Líquido acumulado
          </Text>
        </View>

        {/* Card Entradas */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
              <TrendingUp size={20} color="#16A34A" />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Entradas</Text>
          </View>
          <Text style={[styles.cardValue, { color: colors.success }]}>
            {formatCentavosToBRL(totalEntradas)}
          </Text>
          <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
            Total recebido
          </Text>
        </View>

        {/* Card Vendas Concluídas */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#F3E8FF' }]}>
              <Receipt size={20} color="#9333EA" />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Operações</Text>
          </View>
          <Text style={[styles.cardValue, { color: colors.text }]}>{qtdVendasHoje}</Text>
          <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
            Registros cadastrados
          </Text>
        </View>

        {/* Card Estoque Crítico */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
              <AlertTriangle size={20} color="#D97706" />
            </View>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Estoque Crítico</Text>
          </View>
          <Text style={[styles.cardValue, { color: qtdEstoqueCritico > 0 ? colors.warning : colors.text }]}>
            {qtdEstoqueCritico}
          </Text>
          <Text style={[styles.cardSubtext, { color: colors.textSecondary }]}>
            {qtdEstoqueCritico > 0 ? 'Itens abaixo do mínimo' : 'Estoque regular'}
          </Text>
        </View>
      </View>

      {/* Ações Rápidas */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Ações Rápidas</Text>
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/pdv')}>
          <PlusCircle size={20} color="#FFFFFF" />
          <Text style={styles.actionBtnText}>Nova Venda (PDV)</Text>
          <ArrowRight size={18} color="#FFFFFF" style={styles.actionArrow} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtnSecondary, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => router.push('/estoque')}>
          <PackagePlus size={20} color={colors.primary} />
          <Text style={[styles.actionBtnSecondaryText, { color: colors.text }]}>Gerenciar Estoque</Text>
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
    padding: 16,
    paddingBottom: 32,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  sectionHeader: {
    marginBottom: 20,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  welcomeText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  card: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  cardValue: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardSubtext: {
    fontSize: 11,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  actionsContainer: {
    gap: 12,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
    flex: 1,
  },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  actionBtnSecondaryText: {
    fontWeight: '600',
    fontSize: 15,
    flex: 1,
  },
  actionArrow: {
    marginLeft: 'auto',
  },
});
