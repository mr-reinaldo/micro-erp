import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { Search, AlertTriangle, PackageCheck, Barcode } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository } from '@/repositories/produto.repository';
import type { ProdutoComCategoria } from '@/repositories/produto.repository';
import { formatCentavosToBRL, formatBpsToPercentual } from '@/utils/currency';
import { Colors } from '@/constants/theme';

export default function EstoqueScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const carregarProdutos = useCallback(async () => {
    try {
      const repo = new ProdutoRepository(db);
      const lista = await repo.listar({ query: busca });
      setProdutos(lista);
    } catch (err) {
      console.error('[Estoque] Erro ao carregar catálogo:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca]);

  useEffect(() => {
    carregarProdutos();
  }, [carregarProdutos]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarProdutos();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Busca */}
      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Buscar produto por nome ou código..."
          placeholderTextColor={colors.textSecondary}
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      {/* Lista de Estoque */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : produtos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <PackageCheck size={36} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Nenhum produto cadastrado no estoque.
          </Text>
        </View>
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isCritico =
              item.controlarEstoque && item.estoqueAtual <= item.estoqueMinimo;

            return (
              <View style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                    </Text>
                    {item.codigoBarras ? (
                      <View style={styles.codeRow}>
                        <Barcode size={14} color={colors.textSecondary} />
                        <Text style={[styles.itemCode, { color: colors.textSecondary }]}>
                          {item.codigoBarras}
                        </Text>
                      </View>
                    ) : item.codigoInterno ? (
                      <Text style={[styles.itemCode, { color: colors.textSecondary }]}>
                        {item.codigoInterno}
                      </Text>
                    ) : null}
                  </View>

                  {isCritico && (
                    <View style={styles.alertBadge}>
                      <AlertTriangle size={14} color="#D97706" />
                      <Text style={styles.alertText}>Estoque Baixo</Text>
                    </View>
                  )}
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.itemFooter}>
                  <View>
                    <Text style={[styles.stockLabel, { color: colors.textSecondary }]}>Estoque Atual</Text>
                    <Text
                      style={[
                        styles.stockValue,
                        { color: isCritico ? colors.warning : colors.text },
                      ]}>
                      {item.estoqueAtual} {item.unidadeMedida}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.stockLabel, { color: colors.textSecondary }]}>Preço de Venda</Text>
                    <Text style={[styles.priceValue, { color: colors.primary }]}>
                      {formatCentavosToBRL(item.precoVendaCentavos)}
                    </Text>
                    <Text style={[styles.marginText, { color: colors.textSecondary }]}>
                      Margem: {formatBpsToPercentual(item.margemLucroBps)}
                    </Text>
                  </View>
                </View>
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  listContent: {
    gap: 12,
    paddingBottom: 24,
  },
  itemCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemCode: {
    fontSize: 12,
  },
  alertBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  alertText: {
    color: '#D97706',
    fontSize: 11,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  stockLabel: {
    fontSize: 11,
    textTransform: 'uppercase',
  },
  stockValue: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  marginText: {
    fontSize: 11,
    marginTop: 2,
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
