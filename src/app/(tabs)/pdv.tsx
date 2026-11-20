import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  useColorScheme,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Search,
  PackageOpen,
  ArrowRight,
  CreditCard,
  Banknote,
  QrCode,
  CalendarClock,
  X,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import type { ProdutoComCategoria } from '@/repositories/produto.repository';
import type { MeioPagamento, Cliente, Categoria } from '@/database/types';
import { formatCentavosToBRL, parseBRLToCentavos } from '@/utils/currency';
import { SelectInput } from '@/components/ui/select-input';
import { Colors } from '@/constants/theme';

interface ItemCarrinho {
  produto: ProdutoComCategoria;
  quantidade: number;
}

export default function PdvScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  // Estados principais
  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [categoriaAtiva, setCategoriaAtiva] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);

  // Carrinho e Checkout
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [modalCarrinhoVisivel, setModalCarrinhoVisivel] = useState(false);
  const [meioSelecionadoId, setMeioSelecionadoId] = useState<number | null>(null);
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<number | null>(null);
  const [descontoStr, setDescontoStr] = useState('');
  const [valorRecebidoStr, setValorRecebidoStr] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregarDados = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const catRepo = new CategoriaRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);
      const cliRepo = new ClienteRepository(db);

      const [listaProd, listaCat, listaMeios, listaCli] = await Promise.all([
        prodRepo.listar({
          query: busca,
          categoriaId: categoriaAtiva ?? undefined,
        }),
        catRepo.listar('PRODUTO'),
        meioRepo.listar(true),
        cliRepo.listar({ limit: 50 }),
      ]);

      setProdutos(listaProd);
      setCategorias(listaCat);
      setMeiosPagamento(listaMeios);
      setClientes(listaCli);

      if (listaMeios.length > 0 && meioSelecionadoId === null) {
        setMeioSelecionadoId(listaMeios[0].id);
      }
    } catch (err) {
      console.error('[PDV] Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
    }
  }, [db, busca, categoriaAtiva, meioSelecionadoId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados])
  );

  // Gestão do Carrinho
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

  const limparCarrinho = () => {
    Alert.alert('Esvaziar Carrinho', 'Deseja remover todos os itens do carrinho?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Esvaziar', style: 'destructive', onPress: () => setCarrinho([]) },
    ]);
  };

  // Cálculos financeiros do carrinho
  const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
  const subtotalCentavos = carrinho.reduce(
    (acc, item) => acc + item.quantidade * item.produto.precoVendaCentavos,
    0
  );
  const descontoCentavos = parseBRLToCentavos(descontoStr);
  const totalFinalCentavos = Math.max(0, subtotalCentavos - descontoCentavos);

  // Troco em dinheiro
  const meioSelecionado = meiosPagamento.find((m) => m.id === meioSelecionadoId);
  const isDinheiro = meioSelecionado?.tipo === 'DINHEIRO';
  const valorRecebidoCentavos = parseBRLToCentavos(valorRecebidoStr);
  const trocoCentavos = Math.max(0, valorRecebidoCentavos - totalFinalCentavos);

  const finalizarVenda = async () => {
    if (carrinho.length === 0) {
      Alert.alert('Atenção', 'Adicione pelo menos um item ao carrinho.');
      return;
    }

    if (!meioSelecionadoId) {
      Alert.alert('Atenção', 'Selecione um meio de pagamento.');
      return;
    }

    if (meioSelecionado?.tipo === 'FIADO' && !clienteSelecionadoId) {
      Alert.alert('Atenção', 'Para vendas no Fiado, é obrigatório selecionar um cliente.');
      return;
    }

    try {
      setSalvando(true);
      const vendaRepo = new VendaRepository(db);

      await vendaRepo.criar({
        tipoOperacao: 'VENDA',
        status: 'CONCLUIDO',
        clienteId: clienteSelecionadoId ?? undefined,
        descontoCentavos: descontoCentavos > 0 ? descontoCentavos : undefined,
        itens: carrinho.map((item) => ({
          tipoItem: 'PRODUTO',
          produtoId: item.produto.id,
          descricaoSnapshot: item.produto.nome,
          quantidade: item.quantidade,
          precoUnitarioCentavos: item.produto.precoVendaCentavos,
          custoUnitarioCentavos: item.produto.precoCustoCentavos,
        })),
        pagamento: {
          meioPagamentoId: meioSelecionadoId,
        },
      });

      Alert.alert('Venda Realizada!', 'A venda foi registrada com sucesso no caixa e estoque.', [
        {
          text: 'OK',
          onPress: () => {
            setCarrinho([]);
            setDescontoStr('');
            setValorRecebidoStr('');
            setClienteSelecionadoId(null);
            setModalCarrinhoVisivel(false);
            carregarDados();
          },
        },
      ]);
    } catch (err: any) {
      Alert.alert('Erro ao finalizar venda', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const getPaymentIcon = (tipo: string) => {
    switch (tipo) {
      case 'DINHEIRO':
        return <Banknote size={16} color="#16A34A" />;
      case 'PIX':
        return <QrCode size={16} color="#0D9488" />;
      case 'DEBITO':
      case 'CREDITO':
        return <CreditCard size={16} color="#2563EB" />;
      case 'FIADO':
        return <CalendarClock size={16} color="#EA580C" />;
      default:
        return <CreditCard size={16} color={colors.textSecondary} />;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Barra de Busca de Produtos */}
      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Buscar produto por nome ou código..."
          placeholderTextColor={colors.textSecondary}
          value={busca}
          onChangeText={setBusca}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Filtro de Categorias */}
      {categorias.length > 0 && (
        <View style={styles.categoriesSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
            <TouchableOpacity
              style={[
                styles.categoryChip,
                categoriaAtiva === null
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              onPress={() => setCategoriaAtiva(null)}>
              <Text
                style={[
                  styles.categoryChipText,
                  { color: categoriaAtiva === null ? '#FFFFFF' : colors.text },
                ]}>
                Todos
              </Text>
            </TouchableOpacity>

            {categorias.map((cat) => {
              const active = categoriaAtiva === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.categoryChip,
                    active
                      ? { backgroundColor: colors.primary, borderColor: colors.primary }
                      : { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                  onPress={() => setCategoriaAtiva(cat.id)}>
                  <Text
                    style={[
                      styles.categoryChipText,
                      { color: active ? '#FFFFFF' : colors.text },
                    ]}>
                    {cat.nome}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Catálogo de Produtos em Grade 2 Colunas */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : produtos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <PackageOpen size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {busca ? 'Nenhum produto encontrado' : 'Catálogo vazio'}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            {busca
              ? `Nenhum item corresponde à pesquisa "${busca}".`
              : 'Cadastre seus produtos no estoque para iniciar as vendas.'}
          </Text>
          {!busca && (
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push('/estoque')}>
              <Text style={styles.emptyBtnText}>Ir para o Estoque</Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={[
            styles.catalogGrid,
            { paddingBottom: carrinho.length > 0 ? 90 : 20 },
          ]}
          renderItem={({ item }) => {
            const itemNoCarrinho = carrinho.find((c) => c.produto.id === item.id);
            const semEstoque = item.controlarEstoque && item.estoqueAtual <= 0;

            return (
              <TouchableOpacity
                style={[
                  styles.productCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  itemNoCarrinho && { borderColor: colors.primary, borderWidth: 1.5 },
                  semEstoque && { opacity: 0.6 },
                ]}
                activeOpacity={0.7}
                onPress={() => adicionarAoCarrinho(item)}>
                {itemNoCarrinho && (
                  <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}>
                    <Text style={styles.cartBadgeText}>{itemNoCarrinho.quantidade}</Text>
                  </View>
                )}

                <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                  {item.nome}
                </Text>

                <View style={styles.productFooter}>
                  <View>
                    <Text style={[styles.productPrice, { color: colors.primary }]}>
                      {formatCentavosToBRL(item.precoVendaCentavos)}
                    </Text>
                    <Text
                      style={[
                        styles.productStock,
                        { color: semEstoque ? colors.danger : colors.textSecondary },
                      ]}>
                      {semEstoque ? 'Sem estoque' : `${item.estoqueAtual} ${item.unidadeMedida}`}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.addBtnCircle,
                      { backgroundColor: itemNoCarrinho ? colors.primary : colors.backgroundElement },
                    ]}>
                    <Plus size={16} color={itemNoCarrinho ? '#FFF' : colors.text} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Barra Flutuante de Carrinho / Checkout */}
      {carrinho.length > 0 && (
        <View style={[styles.floatingCartBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.floatingCartContent}
            activeOpacity={0.85}
            onPress={() => setModalCarrinhoVisivel(true)}>
            <View style={styles.floatingCartLeft}>
              <View style={[styles.floatingCartIcon, { backgroundColor: colors.primary }]}>
                <ShoppingCart size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={[styles.floatingCartQty, { color: colors.textSecondary }]}>
                  {totalItens} {totalItens === 1 ? 'item' : 'itens'}
                </Text>
                <Text style={[styles.floatingCartTotal, { color: colors.text }]}>
                  {formatCentavosToBRL(totalFinalCentavos)}
                </Text>
              </View>
            </View>

            <View style={[styles.floatingCheckoutBtn, { backgroundColor: colors.success }]}>
              <Text style={styles.floatingCheckoutBtnText}>Cobrar</Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Modal Bottom Sheet: Carrinho Completo e Fechamento */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalCarrinhoVisivel}
        onRequestClose={() => setModalCarrinhoVisivel(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setModalCarrinhoVisivel(false)}
          />

          <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
            {/* Cabeçalho do Carrinho */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.modalHeaderTitleBox}>
                <ShoppingCart size={20} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Carrinho ({totalItens})
                </Text>
              </View>

              <View style={styles.modalHeaderActions}>
                <TouchableOpacity
                  style={styles.clearCartBtn}
                  onPress={limparCarrinho}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Trash2 size={18} color={colors.danger} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setModalCarrinhoVisivel(false)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <X size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              style={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {/* Lista de Itens do Carrinho */}
              <View style={styles.cartItemsContainer}>
                {carrinho.map((item) => (
                  <View
                    key={item.produto.id}
                    style={[styles.cartRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.cartRowInfo}>
                      <Text style={[styles.cartRowName, { color: colors.text }]} numberOfLines={1}>
                        {item.produto.nome}
                      </Text>
                      <Text style={[styles.cartRowUnitPrice, { color: colors.textSecondary }]}>
                        {formatCentavosToBRL(item.produto.precoVendaCentavos)} cada
                      </Text>
                    </View>

                    <View style={styles.qtyControlBox}>
                      <TouchableOpacity
                        style={[styles.qtyBtn, { borderColor: colors.border }]}
                        onPress={() => alterarQuantidade(item.produto.id, -1)}>
                        <Minus size={14} color={colors.text} />
                      </TouchableOpacity>

                      <Text style={[styles.qtyText, { color: colors.text }]}>
                        {item.quantidade}
                      </Text>

                      <TouchableOpacity
                        style={[styles.qtyBtn, { borderColor: colors.border }]}
                        onPress={() => alterarQuantidade(item.produto.id, 1)}>
                        <Plus size={14} color={colors.text} />
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.cartRowTotal, { color: colors.text }]}>
                      {formatCentavosToBRL(item.quantidade * item.produto.precoVendaCentavos)}
                    </Text>

                    <TouchableOpacity
                      style={styles.cartRowDelete}
                      onPress={() => removerDoCarrinho(item.produto.id)}>
                      <Trash2 size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {/* Seletor de Cliente */}
              <View style={[styles.sectionBox, { borderTopColor: colors.border }]}>
                <SelectInput
                  label="Cliente (opcional - obrigatório para fiado)"
                  placeholder="Consumidor Final"
                  value={clienteSelecionadoId ?? 0}
                  searchable={true}
                  options={[
                    { label: 'Consumidor Final (Padrão)', value: 0 },
                    ...clientes.map((cli) => ({
                      label: cli.nome,
                      value: cli.id,
                      subtitle: cli.documento ? `Doc: ${cli.documento}` : undefined,
                    })),
                  ]}
                  onSelect={(val) => setClienteSelecionadoId(val === 0 ? null : Number(val))}
                />
              </View>

              {/* Meios de Pagamento */}
              <View style={[styles.sectionBox, { borderTopColor: colors.border }]}>
                <View style={styles.sectionHeaderRow}>
                  <CreditCard size={16} color={colors.primary} />
                  <Text style={[styles.sectionSubtitle, { color: colors.text }]}>
                    Forma de Pagamento
                  </Text>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalChips}>
                  {meiosPagamento.map((meio) => {
                    const active = meioSelecionadoId === meio.id;
                    return (
                      <TouchableOpacity
                        key={meio.id}
                        style={[
                          styles.paymentCardChip,
                          active
                            ? { backgroundColor: colors.primary, borderColor: colors.primary }
                            : { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                        ]}
                        onPress={() => setMeioSelecionadoId(meio.id)}>
                        {getPaymentIcon(meio.tipo)}
                        <Text
                          style={[
                            styles.paymentCardText,
                            { color: active ? '#FFFFFF' : colors.text },
                          ]}>
                          {meio.nome}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Calculadora de Dinheiro & Troco */}
              {isDinheiro && (
                <View
                  style={[
                    styles.cashBox,
                    { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                  ]}>
                  <Text style={[styles.cashBoxLabel, { color: colors.textSecondary }]}>
                    Valor em Dinheiro Entregue pelo Cliente:
                  </Text>
                  <TextInput
                    style={[styles.cashInput, { color: colors.text, borderColor: colors.border }]}
                    placeholder="0,00"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    value={valorRecebidoStr}
                    onChangeText={setValorRecebidoStr}
                  />

                  {valorRecebidoCentavos > 0 && (
                    <View style={styles.trocoRow}>
                      <Text style={[styles.trocoLabel, { color: colors.text }]}>Troco:</Text>
                      <Text
                        style={[
                          styles.trocoValue,
                          {
                            color:
                              valorRecebidoCentavos >= totalFinalCentavos
                                ? colors.success
                                : colors.danger,
                          },
                        ]}>
                        {valorRecebidoCentavos >= totalFinalCentavos
                          ? formatCentavosToBRL(trocoCentavos)
                          : 'Valor insuficiente'}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Campo de Desconto */}
              <View style={[styles.descontoRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.descontoLabel, { color: colors.textSecondary }]}>
                    Desconto (R$)
                  </Text>
                </View>
                <TextInput
                  style={[styles.descontoInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="0,00"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="numeric"
                  value={descontoStr}
                  onChangeText={setDescontoStr}
                />
              </View>

              {/* Resumo de Valores */}
              <View style={[styles.summaryBox, { backgroundColor: colors.backgroundElement }]}>
                <View style={styles.summaryItemRow}>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>Subtotal</Text>
                  <Text style={[styles.summaryText, { color: colors.text }]}>
                    {formatCentavosToBRL(subtotalCentavos)}
                  </Text>
                </View>

                {descontoCentavos > 0 && (
                  <View style={styles.summaryItemRow}>
                    <Text style={[styles.summaryText, { color: colors.danger }]}>Desconto</Text>
                    <Text style={[styles.summaryText, { color: colors.danger }]}>
                      - {formatCentavosToBRL(descontoCentavos)}
                    </Text>
                  </View>
                )}

                <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />

                <View style={styles.summaryItemRow}>
                  <Text style={[styles.summaryTotalLabel, { color: colors.text }]}>Total a Pagar</Text>
                  <Text style={[styles.summaryTotalValue, { color: colors.primary }]}>
                    {formatCentavosToBRL(totalFinalCentavos)}
                  </Text>
                </View>
              </View>

              {/* Botão Concluir Venda */}
              <TouchableOpacity
                style={[
                  styles.submitSaleBtn,
                  { backgroundColor: colors.success },
                  salvando && { opacity: 0.7 },
                ]}
                disabled={salvando}
                onPress={finalizarVenda}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={20} color="#FFF" />
                    <Text style={styles.submitSaleBtnText}>Concluir Venda</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  categoriesSection: {
    marginBottom: 10,
  },
  categoryScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  catalogGrid: {
    gap: 12,
    paddingTop: 4,
  },
  columnWrapper: {
    gap: 12,
  },
  productCard: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    position: 'relative',
    minHeight: 110,
    justifyContent: 'space-between',
  },
  cartBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    zIndex: 10,
  },
  cartBadgeText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
    marginBottom: 8,
    paddingRight: 20,
  },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '800',
  },
  productStock: {
    fontSize: 11,
    marginTop: 2,
  },
  addBtnCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    marginTop: 60,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 14,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 20,
    gap: 8,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  floatingCartBar: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  floatingCartContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  floatingCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  floatingCartIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingCartQty: {
    fontSize: 12,
  },
  floatingCartTotal: {
    fontSize: 18,
    fontWeight: '800',
  },
  floatingCheckoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  floatingCheckoutBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalHeaderTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  clearCartBtn: {
    padding: 4,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalScroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  cartItemsContainer: {
    marginBottom: 8,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  cartRowUnitPrice: {
    fontSize: 12,
    marginTop: 2,
  },
  qtyControlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 10,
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
  cartRowTotal: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 64,
    textAlign: 'right',
  },
  cartRowDelete: {
    padding: 6,
    marginLeft: 6,
  },
  sectionBox: {
    paddingTop: 14,
    marginTop: 6,
    borderTopWidth: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  horizontalChips: {
    gap: 8,
    paddingBottom: 4,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  choiceChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  paymentCardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  paymentCardText: {
    fontSize: 13,
    fontWeight: '600',
  },
  cashBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
  },
  cashBoxLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  cashInput: {
    height: 42,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 15,
    fontWeight: '700',
  },
  trocoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  trocoLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  trocoValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  descontoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: 1,
  },
  descontoLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  descontoInput: {
    width: 100,
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    textAlign: 'right',
    fontSize: 14,
  },
  summaryBox: {
    padding: 14,
    borderRadius: 12,
    marginTop: 14,
    gap: 8,
  },
  summaryItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryText: {
    fontSize: 13,
  },
  summaryDivider: {
    height: 1,
    marginVertical: 4,
  },
  summaryTotalLabel: {
    fontSize: 16,
    fontWeight: '800',
  },
  summaryTotalValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  submitSaleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 16,
    marginBottom: 10,
    gap: 8,
  },
  submitSaleBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
