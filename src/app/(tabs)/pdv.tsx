import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { ShoppingCart, Plus, Minus, Trash2, CheckCircle2, Search } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import type { ProdutoComCategoria } from '@/repositories/produto.repository';
import type { MeioPagamento } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { Colors } from '@/constants/theme';

interface ItemCarrinho {
  produto: ProdutoComCategoria;
  quantidade: number;
}

export default function PdvScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [meioSelecionado, setMeioSelecionado] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregarDados = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [listaProd, listaMeios] = await Promise.all([
        prodRepo.listar({ query: busca }),
        meioRepo.listar(true),
      ]);

      setProdutos(listaProd);
      setMeiosPagamento(listaMeios);
      if (listaMeios.length > 0 && meioSelecionado === null) {
        setMeioSelecionado(listaMeios[0].id);
      }
    } catch (err) {
      console.error('[PDV] Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
    }
  }, [db, busca, meioSelecionado]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const adicionarAoCarrinho = (produto: ProdutoComCategoria) => {
    setCarrinho((prev) => {
      const index = prev.findIndex((item) => item.produto.id === produto.id);
      if (index >= 0) {
        const novo = [...prev];
        novo[index].quantidade += 1;
        return novo;
      }
      return [...prev, { produto, quantidade: 1 }];
    });
  };

  const alterarQuantidade = (produtoId: number, delta: number) => {
    setCarrinho((prev) => {
      return prev
        .map((item) => {
          if (item.produto.id === produtoId) {
            const novaQtd = item.quantidade + delta;
            return novaQtd > 0 ? { ...item, quantidade: novaQtd } : null;
          }
          return item;
        })
        .filter(Boolean) as ItemCarrinho[];
    });
  };

  const removerDoCarrinho = (produtoId: number) => {
    setCarrinho((prev) => prev.filter((item) => item.produto.id !== produtoId));
  };

  const totalCentavos = carrinho.reduce((acc, item) => {
    return acc + item.quantidade * item.produto.precoVendaCentavos;
  }, 0);

  const finalizarVenda = async () => {
    if (carrinho.length === 0) {
      Alert.alert('Atenção', 'Adicione pelo menos um item ao carrinho.');
      return;
    }

    if (!meioSelecionado) {
      Alert.alert('Atenção', 'Selecione um meio de pagamento.');
      return;
    }

    try {
      setSalvando(true);
      const vendaRepo = new VendaRepository(db);

      await vendaRepo.criar({
        tipoOperacao: 'VENDA',
        status: 'CONCLUIDO',
        itens: carrinho.map((item) => ({
          tipoItem: 'PRODUTO',
          produtoId: item.produto.id,
          descricaoSnapshot: item.produto.nome,
          quantidade: item.quantidade,
          precoUnitarioCentavos: item.produto.precoVendaCentavos,
          custoUnitarioCentavos: item.produto.precoCustoCentavos,
        })),
        pagamento: {
          meioPagamentoId: meioSelecionado,
        },
      });

      Alert.alert('Sucesso', 'Venda finalizada e registrada no estoque e caixa!');
      setCarrinho([]);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao finalizar venda', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Busca de Produtos */}
      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Buscar produto ou código..."
          placeholderTextColor={colors.textSecondary}
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      {/* Lista de Produtos do Catálogo */}
      <View style={styles.catalogSection}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Catálogo</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <FlatList
            data={produtos}
            keyExtractor={(item) => String(item.id)}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catalogList}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.productCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => adicionarAoCarrinho(item)}>
                <Text style={[styles.productName, { color: colors.text }]} numberOfLines={1}>
                  {item.nome}
                </Text>
                <Text style={[styles.productPrice, { color: colors.primary }]}>
                  {formatCentavosToBRL(item.precoVendaCentavos)}
                </Text>
                <Text style={[styles.productStock, { color: colors.textSecondary }]}>
                  Estoque: {item.estoqueAtual} {item.unidadeMedida}
                </Text>
                <View style={[styles.addBadge, { backgroundColor: colors.primary }]}>
                  <Plus size={14} color="#FFF" />
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      {/* Carrinho da Venda Atual */}
      <View style={[styles.cartSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cartHeader}>
          <ShoppingCart size={18} color={colors.primary} />
          <Text style={[styles.cartTitle, { color: colors.text }]}>Carrinho ({carrinho.length})</Text>
        </View>

        {carrinho.length === 0 ? (
          <View style={styles.emptyCart}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Nenhum item selecionado
            </Text>
          </View>
        ) : (
          <FlatList
            data={carrinho}
            keyExtractor={(item) => String(item.produto.id)}
            style={styles.cartItemsList}
            renderItem={({ item }) => (
              <View style={[styles.cartRow, { borderBottomColor: colors.border }]}>
                <View style={styles.cartRowInfo}>
                  <Text style={[styles.cartRowName, { color: colors.text }]} numberOfLines={1}>
                    {item.produto.nome}
                  </Text>
                  <Text style={[styles.cartRowPrice, { color: colors.textSecondary }]}>
                    {formatCentavosToBRL(item.produto.precoVendaCentavos)} un
                  </Text>
                </View>

                <View style={styles.qtyContainer}>
                  <TouchableOpacity
                    style={[styles.qtyBtn, { borderColor: colors.border }]}
                    onPress={() => alterarQuantidade(item.produto.id, -1)}>
                    <Minus size={14} color={colors.text} />
                  </TouchableOpacity>

                  <Text style={[styles.qtyText, { color: colors.text }]}>{item.quantidade}</Text>

                  <TouchableOpacity
                    style={[styles.qtyBtn, { borderColor: colors.border }]}
                    onPress={() => alterarQuantidade(item.produto.id, 1)}>
                    <Plus size={14} color={colors.text} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => removerDoCarrinho(item.produto.id)}>
                    <Trash2 size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        )}

        {/* Seleção de Pagamento */}
        <View style={styles.paymentSelector}>
          <Text style={[styles.paymentLabel, { color: colors.textSecondary }]}>Pagamento:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {meiosPagamento.map((meio) => {
              const selected = meioSelecionado === meio.id;
              return (
                <TouchableOpacity
                  key={meio.id}
                  style={[
                    styles.paymentChip,
                    {
                      backgroundColor: selected ? colors.primary : colors.backgroundElement,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setMeioSelecionado(meio.id)}>
                  <Text
                    style={[
                      styles.paymentChipText,
                      { color: selected ? '#FFF' : colors.text },
                    ]}>
                    {meio.nome}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Barra de Fechamento */}
        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <View>
            <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>Total a pagar</Text>
            <Text style={[styles.totalValue, { color: colors.text }]}>
              {formatCentavosToBRL(totalCentavos)}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.checkoutBtn,
              { backgroundColor: carrinho.length > 0 ? colors.success : colors.backgroundSelected },
            ]}
            disabled={carrinho.length === 0 || salvando}
            onPress={finalizarVenda}>
            {salvando ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <CheckCircle2 size={18} color="#FFF" />
                <Text style={styles.checkoutBtnText}>Concluir</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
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
    marginBottom: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  catalogSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  catalogList: {
    gap: 10,
  },
  productCard: {
    width: 140,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
  },
  productName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  productPrice: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  productStock: {
    fontSize: 11,
  },
  addBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartSection: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  cartTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyCart: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  cartItemsList: {
    flex: 1,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  cartRowInfo: {
    flex: 1,
    marginRight: 8,
  },
  cartRowName: {
    fontSize: 14,
    fontWeight: '600',
  },
  cartRowPrice: {
    fontSize: 12,
    marginTop: 2,
  },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyText: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 20,
    textAlign: 'center',
  },
  removeBtn: {
    padding: 4,
    marginLeft: 4,
  },
  paymentSelector: {
    paddingVertical: 10,
    gap: 8,
  },
  paymentLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  paymentChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 8,
  },
  paymentChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  totalLabel: {
    fontSize: 11,
    textTransform: 'uppercase',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  checkoutBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
