import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  useColorScheme,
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
  Boxes,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import type { ProdutoComCategoria } from '@/repositories/produto.repository';
import type { MeioPagamento, Cliente, Categoria } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { SelectInput } from '@/components/ui/select-input';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { CurrencyInput } from '@/components/ui/masked-inputs';

interface ItemCarrinho {
  produto: ProdutoComCategoria;
  quantidade: number;
}

export default function PdvScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset, tabBottomInset } = useAppSafeArea();

  // Estados principais
  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [categoriaAtiva, setCategoriaAtiva] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);

  // Carrinho e Checkout (valores estritamente em centavos inteiros)
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [modalCarrinhoVisivel, setModalCarrinhoVisivel] = useState(false);
  const [meioSelecionadoId, setMeioSelecionadoId] = useState<number | null>(null);
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<number | null>(null);
  const [descontoCentavos, setDescontoCentavos] = useState(0);
  const [valorRecebidoCentavos, setValorRecebidoCentavos] = useState(0);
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

  // Operações do Carrinho
  const adicionarAoCarrinho = (produto: ProdutoComCategoria) => {
    setCarrinho((prev) => {
      const index = prev.findIndex((i) => i.produto.id === produto.id);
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
    setCarrinho((prev) => prev.filter((i) => i.produto.id !== produtoId));
  };

  const limparCarrinho = () => {
    setCarrinho([]);
    setDescontoCentavos(0);
    setValorRecebidoCentavos(0);
  };

  // Totais do carrinho em centavos
  const totalItensQtd = carrinho.reduce((sum, item) => sum + item.quantidade, 0);
  const subtotalCentavos = carrinho.reduce(
    (sum, item) => sum + item.quantidade * item.produto.precoVendaCentavos,
    0
  );
  const totalFinalCentavos = Math.max(0, subtotalCentavos - descontoCentavos);

  // Meio de pagamento atual
  const meioAtual = meiosPagamento.find((m) => m.id === meioSelecionadoId);
  const isDinheiro = meioAtual?.tipo === 'DINHEIRO';
  const isFiado = meioAtual?.tipo === 'FIADO';
  const trocoCentavos = Math.max(0, valorRecebidoCentavos - totalFinalCentavos);

  const getPaymentIcon = (tipo: string) => {
    switch (tipo) {
      case 'DINHEIRO':
        return <Banknote size={16} color={colors.primary} strokeWidth={2} />;
      case 'PIX':
        return <QrCode size={16} color={colors.primary} strokeWidth={2} />;
      case 'FIADO':
        return <CalendarClock size={16} color={colors.primary} strokeWidth={2} />;
      default:
        return <CreditCard size={16} color={colors.primary} strokeWidth={2} />;
    }
  };

  const finalizarVenda = async () => {
    if (carrinho.length === 0) {
      Alert.alert('Aviso', 'O carrinho está vazio.');
      return;
    }
    if (!meioSelecionadoId) {
      Alert.alert('Validação', 'Por favor, selecione um meio de pagamento.');
      return;
    }
    if (isFiado && !clienteSelecionadoId) {
      Alert.alert('Fiado Exige Cliente', 'Para vendas a prazo/fiado, selecione o cliente cadastrado.');
      return;
    }
    if (isDinheiro && valorRecebidoCentavos > 0 && valorRecebidoCentavos < totalFinalCentavos) {
      Alert.alert('Valor Insuficiente', 'O valor entregue pelo cliente é menor que o total a pagar.');
      return;
    }

    try {
      setSalvando(true);
      const vendaRepo = new VendaRepository(db);

      await vendaRepo.criar({
        clienteId: clienteSelecionadoId || undefined,
        descontoCentavos,
        itens: carrinho.map((item) => ({
          tipoItem: 'PRODUTO',
          produtoId: item.produto.id,
          quantidade: item.quantidade,
          precoUnitarioCentavos: item.produto.precoVendaCentavos,
          custoUnitarioCentavos: item.produto.precoCustoCentavos,
          descricaoSnapshot: item.produto.nome,
        })),
        pagamento: {
          meioPagamentoId: meioSelecionadoId,
        },
      });

      const trocoMsg = isDinheiro && trocoCentavos > 0
        ? `\nTroco: ${formatCentavosToBRL(trocoCentavos)}`
        : '';

      Alert.alert('Venda Concluída!', `Total: ${formatCentavosToBRL(totalFinalCentavos)}${trocoMsg}`);
      limparCarrinho();
      setModalCarrinhoVisivel(false);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao Concluir Venda', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 4 }]}>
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

      {/* Categorias */}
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
              onPress={() => setCategoriaAtiva(null)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.categoryChipText,
                  { color: categoriaAtiva === null ? '#FFF' : colors.textSecondary },
                ]}
              >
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
                  onPress={() => setCategoriaAtiva(cat.id)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      { color: active ? '#FFF' : colors.textSecondary },
                    ]}
                  >
                    {cat.nome}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Catálogo de Produtos */}
      {loading ? (
        <LoadingState message="Carregando produtos para venda..." />
      ) : produtos.length === 0 ? (
        <EmptyState
          icon={<PackageOpen size={36} color={colors.primary} />}
          title="Nenhum produto encontrado"
          description="Cadastre novos produtos no Estoque para começar a vender."
          actionTitle="Ir para o Estoque"
          actionIcon={<Boxes size={18} color="#FFFFFF" strokeWidth={2.2} />}
          onAction={() => router.push('/estoque')}
        />
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          contentContainerStyle={[
            styles.catalogGrid,
            { paddingBottom: carrinho.length > 0 ? tabBottomInset + 96 : tabBottomInset + 20 },
          ]}
          columnWrapperStyle={styles.columnWrapper}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const itemNoCarrinho = carrinho.find((i) => i.produto.id === item.id);
            const qtdCarrinho = itemNoCarrinho ? itemNoCarrinho.quantidade : 0;

            return (
              <TouchableOpacity
                style={[
                  styles.productCard,
                  { backgroundColor: colors.card, borderColor: qtdCarrinho > 0 ? colors.primary : colors.border },
                  Shadows.card,
                ]}
                activeOpacity={0.75}
                onPress={() => adicionarAoCarrinho(item)}
              >
                {qtdCarrinho > 0 ? (
                  <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}>
                    <Text style={styles.cartBadgeText}>{qtdCarrinho}</Text>
                  </View>
                ) : null}

                <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                  {item.nome}
                </Text>

                <View style={styles.productFooter}>
                  <View style={{ flex: 1, paddingRight: 4 }}>
                    <Text
                      style={[styles.productPrice, { color: colors.primary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatCentavosToBRL(item.precoVendaCentavos)}
                    </Text>
                    <Text style={[styles.productStock, { color: colors.textSecondary }]}>
                      {item.estoqueAtual} {item.unidadeMedida}
                    </Text>
                  </View>

                  <View style={[styles.addBtnCircle, { backgroundColor: colors.backgroundElement }]}>
                    <Plus size={16} color={colors.primary} strokeWidth={2.4} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Barra Flutuante de Carrinho / Checkout */}
      {carrinho.length > 0 && (
        <View
          style={[
            styles.floatingCartBar,
            { backgroundColor: colors.card, borderColor: colors.border, bottom: tabBottomInset + 12 },
            Shadows.modal,
          ]}
        >
          <View style={styles.floatingCartContent}>
            <View style={styles.floatingCartLeft}>
              <View style={[styles.floatingCartIcon, { backgroundColor: '#DCFCE7' }]}>
                <ShoppingCart size={18} color="#16A34A" strokeWidth={2.2} />
              </View>
              <View>
                <Text style={[styles.floatingCartQty, { color: colors.textSecondary }]}>
                  {totalItensQtd} {totalItensQtd === 1 ? 'item' : 'itens'} no carrinho
                </Text>
                <Text style={[styles.floatingCartTotal, { color: colors.text }]} numberOfLines={1}>
                  {formatCentavosToBRL(totalFinalCentavos)}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.floatingCheckoutBtn, { backgroundColor: colors.primary }, Shadows.button]}
              activeOpacity={0.8}
              onPress={() => setModalCarrinhoVisivel(true)}
            >
              <Text style={styles.floatingCheckoutBtnText}>Cobrar</Text>
              <ArrowRight size={16} color="#FFF" strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Modal de Finalização / Checkout (usando AppModal para respeitar os botões do Android) */}
      <AppModal
        visible={modalCarrinhoVisivel}
        onClose={() => setModalCarrinhoVisivel(false)}
        title="Finalizar Venda"
        subtitle={`${totalItensQtd} itens no carrinho`}
      >
        {/* Lista de Itens do Carrinho */}
        <View style={styles.cartItemsContainer}>
          {carrinho.map((item) => (
            <View key={item.produto.id} style={[styles.cartRow, { borderBottomColor: colors.border }]}>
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
                  activeOpacity={0.7}
                  onPress={() => alterarQuantidade(item.produto.id, -1)}
                >
                  <Minus size={13} color={colors.text} strokeWidth={2.2} />
                </TouchableOpacity>

                <Text style={[styles.qtyText, { color: colors.text }]}>{item.quantidade}</Text>

                <TouchableOpacity
                  style={[styles.qtyBtn, { borderColor: colors.border }]}
                  activeOpacity={0.7}
                  onPress={() => alterarQuantidade(item.produto.id, 1)}
                >
                  <Plus size={13} color={colors.text} strokeWidth={2.2} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.cartRowTotal, { color: colors.text }]}>
                {formatCentavosToBRL(item.quantidade * item.produto.precoVendaCentavos)}
              </Text>

              <TouchableOpacity
                style={styles.cartRowDelete}
                activeOpacity={0.7}
                onPress={() => removerDoCarrinho(item.produto.id)}
              >
                <Trash2 size={16} color={colors.danger} strokeWidth={2} />
              </TouchableOpacity>
            </View>
          ))}
        </View>

        {/* Seletor de Cliente */}
        <SelectInput
          label="Cliente (opcional - obrigatório para fiado)"
          placeholder="Consumidor Final"
          value={clienteSelecionadoId ?? 0}
          searchable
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

        {/* Formas de Pagamento em Chips Horizontais */}
        <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 4 }]}>Forma de Pagamento *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalChips}>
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
                activeOpacity={0.7}
                onPress={() => setMeioSelecionadoId(meio.id)}
              >
                {getPaymentIcon(meio.tipo)}
                <Text
                  style={[
                    styles.paymentCardText,
                    { color: active ? '#FFFFFF' : colors.text, fontWeight: active ? '700' : '500' },
                  ]}
                >
                  {meio.nome}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Calculadora de Dinheiro & Troco sem floats */}
        {isDinheiro && (
          <View style={[styles.cashBox, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
            <CurrencyInput
              label="Valor em Dinheiro Entregue pelo Cliente"
              centavos={valorRecebidoCentavos}
              onChangeCentavos={setValorRecebidoCentavos}
            />

            {valorRecebidoCentavos > 0 && (
              <View style={styles.trocoRow}>
                <Text style={[styles.trocoLabel, { color: colors.text }]}>Troco:</Text>
                <Text
                  style={[
                    styles.trocoValue,
                    {
                      color: valorRecebidoCentavos >= totalFinalCentavos ? colors.success : colors.danger,
                    },
                  ]}
                >
                  {valorRecebidoCentavos >= totalFinalCentavos
                    ? formatCentavosToBRL(trocoCentavos)
                    : 'Valor insuficiente'}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Desconto sem floats */}
        <CurrencyInput
          label="Desconto na Venda"
          centavos={descontoCentavos}
          onChangeCentavos={setDescontoCentavos}
        />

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

        <View style={styles.modalActions}>
          <AppButton
            title="Concluir Venda e Emitir"
            onPress={finalizarVenda}
            loading={salvando}
            variant="primary"
            size="lg"
            icon={<CheckCircle2 size={20} color="#FFFFFF" strokeWidth={2.2} />}
          />
        </View>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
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
  floatingCartBar: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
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
    gap: 10,
  },
  floatingCartIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingCartQty: {
    fontSize: 11,
  },
  floatingCartTotal: {
    fontSize: 17,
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
    fontSize: 14,
    fontWeight: '700',
  },
  cartItemsContainer: {
    marginBottom: 12,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    marginRight: 12,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 16,
    textAlign: 'center',
  },
  cartRowTotal: {
    fontSize: 14,
    fontWeight: '700',
    marginRight: 10,
  },
  cartRowDelete: {
    padding: 4,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  horizontalChips: {
    gap: 8,
    paddingVertical: 4,
    marginBottom: 14,
  },
  paymentCardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  paymentCardText: {
    fontSize: 13,
  },
  cashBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  trocoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.1)',
  },
  trocoLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  trocoValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  summaryBox: {
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
  },
  summaryItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
  },
  summaryTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  summaryTotalValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  modalActions: {
    marginTop: 4,
  },
});
