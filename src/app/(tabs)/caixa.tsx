import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import type { LancamentoCaixa } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR } from '@/utils/date';
import { Colors } from '@/constants/theme';

export default function CaixaScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [lancamentos, setLancamentos] = useState<LancamentoCaixa[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [resumo, setResumo] = useState({
    totalEntradasCentavos: 0,
    totalSaidasCentavos: 0,
    saldoLiquidoCentavos: 0,
  });

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const [lista, dadosResumo] = await Promise.all([
        caixaRepo.listar({ limit: 100 }),
        caixaRepo.obterResumoPeriodo(),
      ]);

      setLancamentos(lista);
      setResumo(dadosResumo);
    } catch (err) {
      console.error('[Caixa] Erro ao carregar lançamentos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Resumo do Caixa */}
      <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Saldo do Caixa</Text>
            <Text style={[styles.saldoValue, { color: colors.primary }]}>
              {formatCentavosToBRL(resumo.saldoLiquidoCentavos)}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.indicatorsRow}>
          <View style={styles.indicator}>
            <View style={[styles.indicatorIcon, { backgroundColor: '#DCFCE7' }]}>
              <ArrowDownLeft size={16} color="#16A34A" />
            </View>
            <View>
              <Text style={[styles.indicatorLabel, { color: colors.textSecondary }]}>Entradas</Text>
              <Text style={[styles.indicatorValue, { color: colors.success }]}>
                {formatCentavosToBRL(resumo.totalEntradasCentavos)}
              </Text>
            </View>
          </View>

          <View style={styles.indicator}>
            <View style={[styles.indicatorIcon, { backgroundColor: '#FEE2E2' }]}>
              <ArrowUpRight size={16} color="#DC2626" />
            </View>
            <View>
              <Text style={[styles.indicatorLabel, { color: colors.textSecondary }]}>Saídas</Text>
              <Text style={[styles.indicatorValue, { color: colors.danger }]}>
                {formatCentavosToBRL(resumo.totalSaidasCentavos)}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Extrato de Lançamentos */}
      <Text style={[styles.listTitle, { color: colors.text }]}>Extrato Cronológico</Text>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : lancamentos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Wallet size={36} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Nenhuma movimentação registrada no caixa.
          </Text>
        </View>
      ) : (
        <FlatList
          data={lancamentos}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isEntrada = item.tipo === 'ENTRADA';
            return (
              <View style={[styles.transactionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View
                  style={[
                    styles.transIcon,
                    { backgroundColor: isEntrada ? '#DCFCE7' : '#FEE2E2' },
                  ]}>
                  {isEntrada ? (
                    <ArrowDownLeft size={18} color="#16A34A" />
                  ) : (
                    <ArrowUpRight size={18} color="#DC2626" />
                  )}
                </View>

                <View style={styles.transInfo}>
                  <Text style={[styles.transDesc, { color: colors.text }]} numberOfLines={1}>
                    {item.descricao}
                  </Text>
                  <Text style={[styles.transDate, { color: colors.textSecondary }]}>
                    {formatDateBR(item.dataLancamento)} • {item.origem.replace('_', ' ')}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.transAmount,
                    { color: isEntrada ? colors.success : colors.danger },
                  ]}>
                  {isEntrada ? '+' : '-'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                </Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  summaryCard: {
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  summaryRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  saldoValue: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 4,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  indicatorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  indicatorIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicatorLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  indicatorValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  transIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  transInfo: {
    flex: 1,
  },
  transDesc: {
    fontSize: 14,
    fontWeight: '600',
  },
  transDate: {
    fontSize: 12,
    marginTop: 2,
  },
  transAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
  },
});
