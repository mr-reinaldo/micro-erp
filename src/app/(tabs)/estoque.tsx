import { Colors } from "@/constants/theme";
import { useDatabase } from "@/database";
import type { UNIDADE_MEDIDA } from "@/database/schema";
import type { Categoria } from "@/database/types";
import { CategoriaRepository } from "@/repositories/categoria.repository";
import { EstoqueRepository } from "@/repositories/estoque.repository";
import type { ProdutoComCategoria } from "@/repositories/produto.repository";
import { ProdutoRepository } from "@/repositories/produto.repository";
import {
  calcularMargemLucroBps,
  formatBpsToPercentual,
  formatCentavosToBRL,
  parseBRLToCentavos,
} from "@/utils/currency";
import { SelectInput } from "@/components/ui/select-input";
import { useFocusEffect } from "expo-router";
import {
  AlertTriangle,
  ArrowUpCircle,
  Barcode,
  PackageCheck,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";

export default function EstoqueScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === "dark" ? "dark" : "light"];

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [busca, setBusca] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modais
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [modalEntradaAberto, setModalEntradaAberto] = useState(false);
  const [produtoSelecionado, setProdutoSelecionado] =
    useState<ProdutoComCategoria | null>(null);

  // Form Novo Produto
  const [nome, setNome] = useState("");
  const [codigoBarras, setCodigoBarras] = useState("");
  const [precoCusto, setPrecoCusto] = useState("");
  const [precoVenda, setPrecoVenda] = useState("");
  const [estoqueInicial, setEstoqueInicial] = useState("10");
  const [estoqueMinimo, setEstoqueMinimo] = useState("3");
  const [unidadeMedida, setUnidadeMedida] = useState("UN");
  const [categoriaId, setCategoriaId] = useState<number | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

  // Form Entrada de Estoque
  const [qtdEntrada, setQtdEntrada] = useState("1");

  const carregarDados = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const catRepo = new CategoriaRepository(db);

      const [listaProds, listaCats] = await Promise.all([
        prodRepo.listar({ query: busca }),
        catRepo.listar("PRODUTO"),
      ]);

      setProdutos(listaProds);
      setCategorias(listaCats);
      if (listaCats.length > 0 && !categoriaId) {
        setCategoriaId(listaCats[0].id);
      }
    } catch (err) {
      console.error("[Estoque] Erro ao carregar catálogo:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca, categoriaId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados]),
  );

  const abrirModalNovo = () => {
    setNome("");
    setCodigoBarras("");
    setPrecoCusto("");
    setPrecoVenda("");
    setEstoqueInicial("10");
    setEstoqueMinimo("3");
    setUnidadeMedida("UN");
    setModalNovoAberto(true);
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  // Cálculo de Margem em tempo real
  const custoCent = parseBRLToCentavos(precoCusto);
  const vendaCent = parseBRLToCentavos(precoVenda);
  const margemEstimada = calcularMargemLucroBps(vendaCent, custoCent);

  const salvarNovoProduto = async () => {
    if (!nome.trim()) {
      Alert.alert("Validação", "Por favor, informe o nome do produto.");
      return;
    }
    if (vendaCent <= 0) {
      Alert.alert("Validação", "Por favor, informe um preço de venda válido.");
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
        precoCustoCentavos: custoCent,
        precoVendaCentavos: vendaCent,
        estoqueAtual: qtdIni,
        estoqueMinimo: qtdMin,
        unidadeMedida: unidadeMedida as (typeof UNIDADE_MEDIDA)[number],
        categoriaId: categoriaId || undefined,
        controlarEstoque: true,
      });

      // Se informou estoque inicial positivo, registrar no Kardex
      if (qtdIni > 0) {
        await estRepo.registrarMovimentacao({
          produtoId: novoProduto.id,
          tipoMovimento: "ENTRADA_COMPRA",
          quantidade: qtdIni,
          custoUnitarioCentavos: custoCent,
          motivo: "Saldo de estoque inicial",
        });
      }

      Alert.alert(
        "Sucesso",
        `Produto "${novoProduto.nome}" cadastrado com sucesso!`,
      );
      setModalNovoAberto(false);
      setNome("");
      setCodigoBarras("");
      setPrecoCusto("");
      setPrecoVenda("");
      setEstoqueInicial("10");
      setEstoqueMinimo("3");
      carregarDados();
    } catch (err: any) {
      Alert.alert("Erro ao salvar produto", err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvarEntradaEstoque = async () => {
    if (!produtoSelecionado) return;
    const qtd = parseFloat(qtdEntrada);
    if (isNaN(qtd) || qtd <= 0) {
      Alert.alert("Validação", "Informe uma quantidade positiva para entrada.");
      return;
    }

    try {
      setSalvando(true);
      const estRepo = new EstoqueRepository(db);
      await estRepo.registrarMovimentacao({
        produtoId: produtoSelecionado.id,
        tipoMovimento: "ENTRADA_COMPRA",
        quantidade: qtd,
        custoUnitarioCentavos: produtoSelecionado.precoCustoCentavos,
        motivo: "Entrada manual de reposição",
      });

      Alert.alert(
        "Sucesso",
        `Entrada de ${qtd} ${produtoSelecionado.unidadeMedida} registrada com sucesso!`,
      );
      setModalEntradaAberto(false);
      setQtdEntrada("1");
      setProdutoSelecionado(null);
      carregarDados();
    } catch (err: any) {
      Alert.alert("Erro na entrada", err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Barra de Busca + Botão Novo */}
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

        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={abrirModalNovo}
        >
          <Plus size={20} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Novo</Text>
        </TouchableOpacity>
      </View>

      {/* Lista de Estoque */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : produtos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <PackageCheck size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Nenhum produto cadastrado
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Cadastre os itens da sua loja para controlar estoque e realizar
            vendas no PDV.
          </Text>
          <TouchableOpacity
            style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
            onPress={abrirModalNovo}
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.emptyBtnText}>Cadastrar Primeiro Produto</Text>
          </TouchableOpacity>
        </View>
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
          renderItem={({ item }) => {
            const isCritico =
              item.controlarEstoque && item.estoqueAtual <= item.estoqueMinimo;

            return (
              <View
                style={[
                  styles.itemCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.itemName, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {item.nome}
                    </Text>
                    {item.categoriaNome ? (
                      <Text
                        style={[
                          styles.itemCat,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {item.categoriaNome}
                      </Text>
                    ) : null}
                    {item.codigoBarras ? (
                      <View style={styles.codeRow}>
                        <Barcode size={13} color={colors.textSecondary} />
                        <Text
                          style={[
                            styles.itemCode,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {item.codigoBarras}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    {isCritico && (
                      <View style={styles.alertBadge}>
                        <AlertTriangle size={13} color="#D97706" />
                        <Text style={styles.alertText}>Estoque Baixo</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.quickEntryBtn,
                        { borderColor: colors.primary },
                      ]}
                      onPress={() => {
                        setProdutoSelecionado(item);
                        setModalEntradaAberto(true);
                      }}
                    >
                      <ArrowUpCircle size={14} color={colors.primary} />
                      <Text
                        style={[
                          styles.quickEntryText,
                          { color: colors.primary },
                        ]}
                      >
                        + Repor
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View
                  style={[styles.divider, { backgroundColor: colors.border }]}
                />

                <View style={styles.itemFooter}>
                  <View>
                    <Text
                      style={[
                        styles.stockLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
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

                  <View style={{ alignItems: "flex-end" }}>
                    <Text
                      style={[
                        styles.stockLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Preço de Venda
                    </Text>
                    <Text
                      style={[styles.priceValue, { color: colors.primary }]}
                    >
                      {formatCentavosToBRL(item.precoVendaCentavos)}
                    </Text>
                    <Text
                      style={[
                        styles.marginText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Margem: {formatBpsToPercentual(item.margemLucroBps)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Modal: Novo Produto */}
      <Modal
        visible={modalNovoAberto}
        animationType="slide"
        transparent
        onRequestClose={() => setModalNovoAberto(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setModalNovoAberto(false)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, paddingBottom: 20 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Novo Produto
              </Text>
              <TouchableOpacity
                onPress={() => setModalNovoAberto(false)}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              >
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.formScroll}
            >
              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Nome do Produto *
              </Text>
              <TextInput
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
                placeholder="Ex: Refrigerante Lata 350ml"
                placeholderTextColor={colors.textSecondary}
                value={nome}
                onChangeText={setNome}
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Código de Barras
              </Text>
              <TextInput
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border },
                ]}
                placeholder="Opcional (EAN-13 ou similar)"
                placeholderTextColor={colors.textSecondary}
                value={codigoBarras}
                onChangeText={setCodigoBarras}
                keyboardType="numeric"
              />

              <View style={styles.rowTwoCols}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Preço de Custo (R$)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border },
                    ]}
                    placeholder="0,00"
                    placeholderTextColor={colors.textSecondary}
                    value={precoCusto}
                    onChangeText={setPrecoCusto}
                    keyboardType="numeric"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Preço de Venda (R$) *
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border },
                    ]}
                    placeholder="0,00"
                    placeholderTextColor={colors.textSecondary}
                    value={precoVenda}
                    onChangeText={setPrecoVenda}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              {vendaCent > 0 && (
                <View
                  style={[styles.marginBadge, { backgroundColor: "#F0FDF4" }]}
                >
                  <Text style={styles.marginBadgeText}>
                    Margem estimada sobre o custo:{" "}
                    {formatBpsToPercentual(margemEstimada)}
                  </Text>
                </View>
              )}

              <View style={styles.rowTwoCols}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Estoque Inicial
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border },
                    ]}
                    placeholder="10"
                    placeholderTextColor={colors.textSecondary}
                    value={estoqueInicial}
                    onChangeText={setEstoqueInicial}
                    keyboardType="numeric"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Estoque Mínimo
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border },
                    ]}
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
                  { label: 'Litro (L)', value: 'L' },
                  { label: 'Metro (MT)', value: 'MT' },
                  { label: 'Caixa (CX)', value: 'CX' },
                  { label: 'Pacote (PCT)', value: 'PCT' },
                  { label: 'Grama (G)', value: 'G' },
                  { label: 'Mililitro (ML)', value: 'ML' },
                ]}
                onSelect={(u) => setUnidadeMedida(u as (typeof UNIDADE_MEDIDA)[number])}
              />

              {categorias.length > 0 && (
                <SelectInput
                  label="Categoria do Produto"
                  placeholder="Selecione uma categoria (opcional)"
                  value={categoriaId ?? 0}
                  options={[
                    { label: 'Sem Categoria', value: 0 },
                    ...categorias.map((cat) => ({
                      label: cat.nome,
                      value: cat.id,
                      color: cat.corHex ?? undefined,
                    })),
                  ]}
                  onSelect={(val) => setCategoriaId(val === 0 ? undefined : Number(val))}
                />
              )}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                disabled={salvando}
                onPress={salvarNovoProduto}
              >
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Salvar Produto</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: Repor Estoque */}
      <Modal
        visible={modalEntradaAberto}
        animationType="fade"
        transparent
        onRequestClose={() => setModalEntradaAberto(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setModalEntradaAberto(false)}
          />
          <View
            style={[styles.modalCardSmall, { backgroundColor: colors.card }]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Repor Estoque
              </Text>
              <TouchableOpacity
                onPress={() => setModalEntradaAberto(false)}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              >
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {produtoSelecionado && (
              <View style={{ marginBottom: 14 }}>
                <Text style={[styles.prodNameEntry, { color: colors.text }]}>
                  {produtoSelecionado.nome}
                </Text>
                <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                  Estoque atual: {produtoSelecionado.estoqueAtual}{" "}
                  {produtoSelecionado.unidadeMedida}
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Quantidade de Entrada *
            </Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border },
              ]}
              placeholder="Ex: 5"
              placeholderTextColor={colors.textSecondary}
              value={qtdEntrada}
              onChangeText={setQtdEntrada}
              keyboardType="numeric"
            />

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: colors.primary, marginTop: 14 },
              ]}
              disabled={salvando}
              onPress={salvarEntradaEstoque}
            >
              {salvando ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.saveBtnText}>Confirmar Entrada</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  topBar: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 10,
    gap: 6,
  },
  addBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  itemName: {
    fontSize: 15,
    fontWeight: "700",
  },
  itemCat: {
    fontSize: 12,
    marginTop: 2,
  },
  codeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  itemCode: {
    fontSize: 12,
  },
  alertBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  alertText: {
    color: "#D97706",
    fontSize: 11,
    fontWeight: "700",
  },
  quickEntryBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  quickEntryText: {
    fontSize: 12,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  itemFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  stockLabel: {
    fontSize: 11,
    textTransform: "uppercase",
  },
  stockValue: {
    fontSize: 16,
    fontWeight: "700",
    marginTop: 2,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: "800",
    marginTop: 2,
  },
  marginText: {
    fontSize: 11,
    marginTop: 2,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 12,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  emptyBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "90%",
  },
  modalCardSmall: {
    margin: 20,
    borderRadius: 16,
    padding: 20,
    alignSelf: "center",
    width: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  formScroll: {
    gap: 12,
    paddingBottom: 24,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  rowTwoCols: {
    flexDirection: "row",
    gap: 10,
  },
  marginBadge: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  marginBadgeText: {
    color: "#16A34A",
    fontSize: 12,
    fontWeight: "600",
  },
  unitsRow: {
    flexDirection: "row",
    gap: 8,
  },
  unitChip: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  unitChipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  saveBtn: {
    height: 48,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  prodNameEntry: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
});
