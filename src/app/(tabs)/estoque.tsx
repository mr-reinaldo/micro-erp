import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  useColorScheme,
  Alert,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  Plus,
  Search,
  AlertTriangle,
  ArrowUpCircle,
  Barcode,
  Boxes,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository, type ProdutoComCategoria } from '@/repositories/produto.repository';
import { EstoqueRepository } from '@/repositories/estoque.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import type { Categoria } from '@/database/types';
import type { UNIDADE_MEDIDA } from '@/database/schema';
import {
  formatCentavosToBRL,
  calcularMargemLucroBps,
  formatBpsToPercentual,
} from '@/utils/currency';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { SelectInput } from '@/components/ui/select-input';

export default function EstoqueScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modais
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [modalEntradaAberto, setModalEntradaAberto] = useState(false);
  const [produtoSelecionado, setProdutoSelecionado] = useState<ProdutoComCategoria | null>(null);

  // Form Novo Produto (estritamente em centavos inteiros, sem floats!)
  const [nome, setNome] = useState('');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [custoCentavos, setCustoCentavos] = useState(0);
  const [vendaCentavos, setVendaCentavos] = useState(0);
  const [estoqueInicial, setEstoqueInicial] = useState('10');
  const [estoqueMinimo, setEstoqueMinimo] = useState('3');
  const [unidadeMedida, setUnidadeMedida] = useState('UN');
  const [categoriaId, setCategoriaId] = useState<number | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

  // Form Entrada de Estoque
  const [qtdEntrada, setQtdEntrada] = useState('1');

  const carregarDados = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const catRepo = new CategoriaRepository(db);

      const [listaProds, listaCats] = await Promise.all([
        prodRepo.listar({ query: busca }),
        catRepo.listar('PRODUTO'),
      ]);

      setProdutos(listaProds);
      setCategorias(listaCats);
      if (listaCats.length > 0 && !categoriaId) {
        setCategoriaId(listaCats[0].id);
      }
    } catch (err) {
      console.error('[Estoque] Erro ao carregar catálogo:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca, categoriaId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados])
  );

  const abrirModalNovo = () => {
    setNome('');
    setCodigoBarras('');
    setCustoCentavos(0);
    setVendaCentavos(0);
    setEstoqueInicial('10');
    setEstoqueMinimo('3');
    setUnidadeMedida('UN');
    setModalNovoAberto(true);
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const margemEstimada = calcularMargemLucroBps(vendaCentavos, custoCentavos);

  const salvarNovoProduto = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Por favor, informe o nome do produto.');
      return;
    }
    if (vendaCentavos <= 0) {
      Alert.alert('Validação', 'Por favor, informe um preço de venda válido.');
      return;
    }

    try {
      setSalvando(true);
      const prodRepo = new ProdutoRepository(db);
      const estRepo = new EstoqueRepository(db);

      const qtdIni = parseFloat(estoqueInicial) || 0;
      const qtdMin = parseFloat(estoqueMinimo) || 0;

      const novoProduto = await prodRepo.criar({
        nome: nome.trim(),
        codigoBarras: codigoBarras.trim() || undefined,
        precoCustoCentavos: custoCentavos,
        precoVendaCentavos: vendaCentavos,
        estoqueAtual: qtdIni,
        estoqueMinimo: qtdMin,
        unidadeMedida: unidadeMedida as (typeof UNIDADE_MEDIDA)[number],
        categoriaId: categoriaId || undefined,
        controlarEstoque: true,
      });

      if (qtdIni > 0) {
        await estRepo.registrarMovimentacao({
          produtoId: novoProduto.id,
          tipoMovimento: 'ENTRADA_COMPRA',
          quantidade: qtdIni,
          custoUnitarioCentavos: custoCentavos,
          motivo: 'Saldo de estoque inicial',
        });
      }

      setModalNovoAberto(false);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao salvar produto', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvarEntradaEstoque = async () => {
    if (!produtoSelecionado) return;
    const qtd = parseFloat(qtdEntrada);
    if (isNaN(qtd) || qtd <= 0) {
      Alert.alert('Validação', 'Informe uma quantidade positiva para entrada.');
      return;
    }

    try {
      setSalvando(true);
      const estRepo = new EstoqueRepository(db);
      await estRepo.registrarMovimentacao({
        produtoId: produtoSelecionado.id,
        tipoMovimento: 'ENTRADA_COMPRA',
        quantidade: qtd,
        custoUnitarioCentavos: produtoSelecionado.precoCustoCentavos,
        motivo: 'Reposição rápida de estoque',
      });

      setModalEntradaAberto(false);
      setProdutoSelecionado(null);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro na reposição', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 4 }]}>
      {/* Barra de Busca e Ação Única */}
      <View style={styles.topBar}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Search size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Buscar produto por nome ou código..."
            placeholderTextColor={colors.textSecondary}
            value={busca}
            onChangeText={setBusca}
          />
        </View>

        {/* Botão Novo no topo só aparece se já existirem produtos cadastrados */}
        {produtos.length > 0 ? (
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.primary }, Shadows.button]}
            activeOpacity={0.75}
            onPress={abrirModalNovo}
          >
            <Plus size={18} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.addBtnText}>Novo</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Conteúdo: Loading / Empty State / Lista */}
      {loading ? (
        <LoadingState message="Carregando estoque..." />
      ) : produtos.length === 0 ? (
        <EmptyState
          icon={<Boxes size={34} color={colors.primary} />}
          title="Nenhum produto cadastrado"
          description="Cadastre os itens da sua loja para controlar estoque e realizar vendas com agilidade no PDV."
          actionTitle="Cadastrar Primeiro Produto"
          actionIcon={<Plus size={18} color="#FFFFFF" strokeWidth={2.2} />}
          onAction={abrirModalNovo}
        />
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const isCritico = item.controlarEstoque && item.estoqueAtual <= item.estoqueMinimo;

            return (
              <View
                style={[
                  styles.itemCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                    </Text>
                    {item.categoriaNome ? (
                      <Text style={[styles.itemCat, { color: colors.textSecondary }]}>
                        {item.categoriaNome}
                      </Text>
                    ) : null}
                    {item.codigoBarras ? (
                      <View style={styles.codeRow}>
                        <Barcode size={13} color={colors.textSecondary} />
                        <Text style={[styles.itemCode, { color: colors.textSecondary }]}>
                          {item.codigoBarras}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    {isCritico && (
                      <View style={styles.alertBadge}>
                        <AlertTriangle size={13} color="#D97706" />
                        <Text style={styles.alertText}>Estoque Baixo</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[styles.quickEntryBtn, { borderColor: colors.primary }]}
                      activeOpacity={0.7}
                      onPress={() => {
                        setProdutoSelecionado(item);
                        setModalEntradaAberto(true);
                      }}
                    >
                      <ArrowUpCircle size={14} color={colors.primary} />
                      <Text style={[styles.quickEntryText, { color: colors.primary }]}>
                        + Repor
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.itemFooter}>
                  <View>
                    <Text style={[styles.stockLabel, { color: colors.textSecondary }]}>
                      Estoque Atual
                    </Text>
                    <Text
                      style={[
                        styles.stockValue,
                        { color: isCritico ? colors.warning : colors.text },
                      ]}
                    >
                      {item.estoqueAtual} {item.unidadeMedida}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[styles.priceValue, { color: colors.primary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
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

      {/* Modal: Novo Produto (usando AppModal para respeitar os botões do Android) */}
      <AppModal
        visible={modalNovoAberto}
        onClose={() => setModalNovoAberto(false)}
        title="Novo Produto"
        subtitle="Preencha os dados do item para venda e estoque"
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome do Produto *</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: Café em Grãos 500g"
          placeholderTextColor={colors.textSecondary}
          value={nome}
          onChangeText={setNome}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Código de Barras</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Opcional (EAN-13 ou código interno)"
          placeholderTextColor={colors.textSecondary}
          value={codigoBarras}
          onChangeText={setCodigoBarras}
          keyboardType="numeric"
        />

        <View style={styles.rowTwoCols}>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Preço de Custo"
              centavos={custoCentavos}
              onChangeCentavos={setCustoCentavos}
            />
          </View>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Preço de Venda"
              required
              centavos={vendaCentavos}
              onChangeCentavos={setVendaCentavos}
            />
          </View>
        </View>

        {vendaCentavos > 0 && custoCentavos > 0 ? (
          <View style={[styles.marginBadge, { backgroundColor: '#F0FDF4' }]}>
            <Text style={styles.marginBadgeText}>
              Margem sobre o custo: {formatBpsToPercentual(margemEstimada)}
            </Text>
          </View>
        ) : null}

        <View style={styles.rowTwoCols}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Estoque Inicial</Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="10"
              placeholderTextColor={colors.textSecondary}
              value={estoqueInicial}
              onChangeText={setEstoqueInicial}
              keyboardType="numeric"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Estoque Mínimo</Text>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="3"
              placeholderTextColor={colors.textSecondary}
              value={estoqueMinimo}
              onChangeText={setEstoqueMinimo}
              keyboardType="numeric"
            />
          </View>
        </View>

        <SelectInput
          label="Unidade de Medida"
          value={unidadeMedida}
          options={[
            { label: 'Unidade (UN)', value: 'UN' },
            { label: 'Quilograma (KG)', value: 'KG' },
            { label: 'Grama (G)', value: 'G' },
            { label: 'Litro (L)', value: 'L' },
            { label: 'Metro (M)', value: 'M' },
            { label: 'Caixa (CX)', value: 'CX' },
            { label: 'Pacote (PCT)', value: 'PCT' },
          ]}
          onSelect={(val) => setUnidadeMedida(String(val))}
        />

        {categorias.length > 0 ? (
          <SelectInput
            label="Categoria do Produto"
            value={categoriaId}
            options={categorias.map((c) => ({
              label: c.nome,
              value: c.id,
              color: c.corHex ?? undefined,
            }))}
            onSelect={(val) => setCategoriaId(Number(val))}
          />
        ) : null}

        <View style={styles.modalActions}>
          <AppButton
            title="Salvar Produto"
            onPress={salvarNovoProduto}
            loading={salvando}
            variant="primary"
            size="lg"
          />
        </View>
      </AppModal>

      {/* Modal: Reposição de Estoque */}
      <AppModal
        visible={modalEntradaAberto}
        onClose={() => setModalEntradaAberto(false)}
        title="Repor Estoque"
        subtitle={produtoSelecionado?.nome}
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>
          Quantidade a Adicionar ({produtoSelecionado?.unidadeMedida ?? 'UN'})
        </Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="1"
          placeholderTextColor={colors.textSecondary}
          value={qtdEntrada}
          onChangeText={setQtdEntrada}
          keyboardType="numeric"
          autoFocus
        />

        <View style={styles.modalActions}>
          <AppButton
            title="Confirmar Entrada no Estoque"
            onPress={salvarEntradaEstoque}
            loading={salvando}
            variant="primary"
            size="lg"
          />
        </View>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    gap: 6,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  itemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  itemName: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  itemCat: {
    fontSize: 12,
    marginTop: 2,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  itemCode: {
    fontSize: 11,
  },
  alertBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  alertText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  quickEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  quickEntryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 10,
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stockLabel: {
    fontSize: 11,
  },
  stockValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 1,
  },
  priceValue: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  marginText: {
    fontSize: 11,
    marginTop: 1,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1.2,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  marginBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 14,
  },
  marginBadgeText: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '600',
  },
  modalActions: {
    marginTop: 16,
  },
});
