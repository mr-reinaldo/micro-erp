import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Switch,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository, type ProdutoComCategoria } from '@/repositories/produto.repository';
import { EstoqueRepository } from '@/repositories/estoque.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { FornecedorRepository } from '@/repositories/fornecedor.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type {
  Categoria,
  Produto,
  MovimentacaoEstoque,
  Fornecedor,
  MeioPagamento,
} from '@/database/types';
import type { UNIDADE_MEDIDA } from '@/database/schema';
import {
  formatCentavosToBRL,
  formatBpsToPercentual,
  calcularMargemLucroBps,
} from '@/utils/currency';
import { addDays, formatDateTimeBR, todayYMD } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchToolbar } from '@/components/ui/search-toolbar';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { CurrencyInput, DateInput } from '@/components/ui/masked-inputs';
import { BarcodeScannerModal } from '@/components/ui/barcode-scanner-modal';

type FiltroNivelEstoque = 'TODOS' | 'CRITICO' | 'ZERADO';

export default function EstoqueScreen() {
  const db = useDatabase();
  const { colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contagemGeral, setContagemGeral] = useState({
    totalAtivos: 0,
    qtdCriticos: 0,
    qtdZerados: 0,
  });
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [categoriaFiltroId, setCategoriaFiltroId] = useState<number | null>(null);
  const [filtroNivel, setFiltroNivel] = useState<FiltroNivelEstoque>('TODOS');
  const [filtroAberto, setFiltroAberto] = useState<'NIVEL' | 'CATEGORIA' | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Modal Produto (Novo ou Edição)
  const [modalProdutoAberto, setModalProdutoAberto] = useState(false);
  const [mostrarMaisDetalhesProduto, setMostrarMaisDetalhesProduto] = useState(false);
  const [produtoEditando, setProdutoEditando] = useState<Produto | null>(null);
  const [nome, setNome] = useState('');
  const [descricaoProduto, setDescricaoProduto] = useState('');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [custoCentavos, setCustoCentavos] = useState(0);
  const [vendaCentavos, setVendaCentavos] = useState(0);
  const [estoqueInicial, setEstoqueInicial] = useState('0');
  const [estoqueMinimo, setEstoqueMinimo] = useState('3');
  const [unidadeMedida, setUnidadeMedida] = useState('UN');
  const [modalCategoriaId, setModalCategoriaId] = useState<number | null>(null);
  const [fornecedorPadraoId, setFornecedorPadraoId] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Modal Ajuste / Entrada Integrada de Estoque
  const [modalAjusteAberto, setModalAjusteAberto] = useState(false);
  const [produtoAjuste, setProdutoAjuste] = useState<ProdutoComCategoria | null>(null);
  const [tipoOperacaoAjuste, setTipoOperacaoAjuste] = useState<'ENTRADA' | 'SAIDA'>('ENTRADA');
  const [qtdAjuste, setQtdAjuste] = useState('1');
  const [custoAjusteCentavos, setCustoAjusteCentavos] = useState(0);
  const [atualizarCustoCadastro, setAtualizarCustoCadastro] = useState(false);
  const [fornecedorAjusteId, setFornecedorAjusteId] = useState<number | null>(null);
  const [modoFinanceiroCompra, setModoFinanceiroCompra] = useState<
    'NENHUM' | 'CONTA_PAGAR' | 'CAIXA_AVISTA'
  >('NENHUM');
  const [meioCompraId, setMeioCompraId] = useState<number | null>(null);
  const [vencimentoCompraYMD, setVencimentoCompraYMD] = useState(() => addDays(todayYMD(), 15));
  const [vencimentoCompraValido, setVencimentoCompraValido] = useState(true);
  const [motivoAjuste, setMotivoAjuste] = useState('Reposição de compra');

  // Modal Histórico Kardex
  const [modalKardexAberto, setModalKardexAberto] = useState(false);
  const [produtoKardex, setProdutoKardex] = useState<ProdutoComCategoria | null>(null);
  const [movimentacoesKardex, setMovimentacoesKardex] = useState<MovimentacaoEstoque[]>([]);
  const [carregandoKardex, setCarregandoKardex] = useState(false);

  // Scanner (Zero modais aninhados: fecha modalProdutoAberto antes de abrir o scanner e reabre ao finalizar)
  const [scannerContexto, setScannerContexto] = useState<'BUSCA' | 'CADASTRO' | null>(null);
  const modalTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const exibirFeedback = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackBanner(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (modalTransitionTimerRef.current) clearTimeout(modalTransitionTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (busca === '') {
      setBuscaDebounced('');
      return;
    }
    const timer = setTimeout(() => {
      setBuscaDebounced(busca);
    }, 220);
    return () => clearTimeout(timer);
  }, [busca]);

  const abrirScannerNoCadastro = () => {
    setModalProdutoAberto(false);
    if (modalTransitionTimerRef.current) clearTimeout(modalTransitionTimerRef.current);
    modalTransitionTimerRef.current = setTimeout(() => {
      setScannerContexto('CADASTRO');
    }, 180);
  };

  const fecharScanner = () => {
    const eraCadastro = scannerContexto === 'CADASTRO';
    setScannerContexto(null);
    if (eraCadastro) {
      if (modalTransitionTimerRef.current) clearTimeout(modalTransitionTimerRef.current);
      modalTransitionTimerRef.current = setTimeout(() => {
        setMostrarMaisDetalhesProduto(true);
        setModalProdutoAberto(true);
      }, 180);
    }
  };

  const handleScanEstoque = (codigo: string) => {
    if (scannerContexto === 'CADASTRO') {
      setCodigoBarras(codigo);
      setScannerContexto(null);
      if (modalTransitionTimerRef.current) clearTimeout(modalTransitionTimerRef.current);
      modalTransitionTimerRef.current = setTimeout(() => {
        setMostrarMaisDetalhesProduto(true);
        setModalProdutoAberto(true);
      }, 180);
    } else if (scannerContexto === 'BUSCA') {
      setBusca(codigo);
      setBuscaDebounced(codigo);
      setScannerContexto(null);
    }
  };

  const PAGE_SIZE = 80;

  const carregarAuxiliares = useCallback(async () => {
    try {
      const catRepo = new CategoriaRepository(db);
      const fornRepo = new FornecedorRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [listaCat, listaForn, listaMeios] = await Promise.all([
        catRepo.listar('PRODUTO'),
        fornRepo.listar({ limit: 300 }),
        meioRepo.listar(true),
      ]);

      const meiosSemFiado = listaMeios.filter((m) => m.tipo !== 'FIADO');
      setCategorias(listaCat);
      setFornecedores(listaForn);
      setMeiosPagamento(meiosSemFiado);
      if (meiosSemFiado.length > 0) {
        setMeioCompraId((prev) => prev ?? meiosSemFiado[0].id);
      }
    } catch (err) {
      console.error('[Estoque] Erro ao carregar auxiliares:', err);
    }
  }, [db]);

  const carregarProdutos = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const [listaProd, contagens] = await Promise.all([
        prodRepo.listar({
          query: buscaDebounced,
          categoriaId: categoriaFiltroId ?? undefined,
          nivelEstoque: filtroNivel,
          limit: PAGE_SIZE,
          offset: 0,
        }),
        prodRepo.obterContagemEstoque(),
      ]);

      setProdutos(listaProd);
      setHasMore(listaProd.length === PAGE_SIZE);
      setContagemGeral(contagens);
    } catch (err) {
      console.error('[Estoque] Erro ao carregar produtos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, buscaDebounced, categoriaFiltroId, filtroNivel]);

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const prodRepo = new ProdutoRepository(db);
      const mais = await prodRepo.listar({
        query: buscaDebounced,
        categoriaId: categoriaFiltroId ?? undefined,
        nivelEstoque: filtroNivel,
        limit: PAGE_SIZE,
        offset: produtos.length,
      });
      setProdutos((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarAuxiliares();
      carregarProdutos();
    }, [carregarAuxiliares, carregarProdutos]),
  );

  const abrirModalNovo = () => {
    setProdutoEditando(null);
    setNome('');
    setDescricaoProduto('');
    setCodigoBarras('');
    setCustoCentavos(0);
    setVendaCentavos(0);
    setEstoqueInicial('0');
    setEstoqueMinimo('3');
    setUnidadeMedida('UN');
    setModalCategoriaId(null);
    setFornecedorPadraoId(null);
    setMostrarMaisDetalhesProduto(false);
    setModalProdutoAberto(true);
  };

  const abrirModalEditar = (prod: ProdutoComCategoria) => {
    setProdutoEditando(prod);
    setNome(prod.nome);
    setDescricaoProduto(prod.descricao ?? '');
    setCodigoBarras(prod.codigoBarras ?? '');
    setCustoCentavos(prod.precoCustoCentavos);
    setVendaCentavos(prod.precoVendaCentavos);
    setEstoqueInicial(String(prod.estoqueAtual));
    setEstoqueMinimo(String(prod.estoqueMinimo));
    setUnidadeMedida(prod.unidadeMedida);
    setModalCategoriaId(prod.categoriaId);
    setFornecedorPadraoId(prod.fornecedorPadraoId);
    setMostrarMaisDetalhesProduto(
      Boolean(
        prod.codigoBarras || prod.categoriaId || prod.fornecedorPadraoId || prod.descricao,
      ),
    );
    setModalProdutoAberto(true);
  };

  const confirmarExclusao = (prod: ProdutoComCategoria) => {
    Alert.alert('Excluir Produto', `Deseja realmente excluir o produto "${prod.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            const prodRepo = new ProdutoRepository(db);
            await prodRepo.softDelete(prod.id);
            carregarProdutos();
          } catch (err: any) {
            Alert.alert('Erro ao excluir', err.message ?? String(err));
          }
        },
      },
    ]);
  };

  const abrirModalAjuste = (prod: ProdutoComCategoria) => {
    setProdutoAjuste(prod);
    setTipoOperacaoAjuste('ENTRADA');
    setQtdAjuste('1');
    setCustoAjusteCentavos(prod.precoCustoCentavos);
    setAtualizarCustoCadastro(false);
    setFornecedorAjusteId(prod.fornecedorPadraoId ?? null);
    setModoFinanceiroCompra('NENHUM');
    setVencimentoCompraYMD(addDays(todayYMD(), 15));
    setVencimentoCompraValido(true);
    setMotivoAjuste('Reposição de compra');
    setModalAjusteAberto(true);
  };

  const abrirModalKardex = async (prod: ProdutoComCategoria) => {
    try {
      setProdutoKardex(prod);
      setCarregandoKardex(true);
      setModalKardexAberto(true);
      const estRepo = new EstoqueRepository(db);
      const lista = await estRepo.listarKardex(prod.id, 50);
      setMovimentacoesKardex(lista);
    } catch (err: any) {
      Alert.alert('Erro ao carregar histórico', err.message ?? String(err));
    } finally {
      setCarregandoKardex(false);
    }
  };

  const getTipoMovimentoLabel = (tipo: string) => {
    switch (tipo) {
      case 'ENTRADA_COMPRA':
        return 'Compra / Reposição';
      case 'SAIDA_VENDA':
        return 'Vendido';
      case 'AJUSTE_POSITIVO':
        return 'Entrada manual';
      case 'AJUSTE_NEGATIVO':
        return 'Perda / Baixa';
      case 'ESTORNO':
        return 'Devolvido (venda cancelada)';
      default:
        return tipo.replace('_', ' ');
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarProdutos();
  };

  // Corrigido: ordem correta (custoCentavos, vendaCentavos)
  const margemEstimada = calcularMargemLucroBps(custoCentavos, vendaCentavos);

  const salvarProduto = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Informe o nome do produto.');
      return;
    }
    if (vendaCentavos <= 0) {
      Alert.alert('Validação', 'Informe um preço de venda maior que zero.');
      return;
    }

    const minStr = estoqueMinimo.trim().replace(',', '.');
    const qtdMin = minStr === '' ? 0 : Number(minStr);
    if (isNaN(qtdMin) || qtdMin < 0) {
      Alert.alert('Validação', 'Informe um estoque mínimo numérico válido (0 ou maior).');
      return;
    }

    const iniStr = estoqueInicial.trim().replace(',', '.');
    const qtdIni = iniStr === '' ? 0 : Number(iniStr);
    if (!produtoEditando && (isNaN(qtdIni) || qtdIni < 0)) {
      Alert.alert('Validação', 'Informe um saldo inicial numérico válido (0 ou maior).');
      return;
    }

    try {
      setSalvando(true);
      const prodRepo = new ProdutoRepository(db);
      const estRepo = new EstoqueRepository(db);

      if (produtoEditando) {
        await prodRepo.atualizar(produtoEditando.id, {
          nome: nome.trim(),
          descricao: descricaoProduto.trim() || null,
          codigoBarras: codigoBarras.trim() || null,
          precoCustoCentavos: custoCentavos,
          precoVendaCentavos: vendaCentavos,
          estoqueMinimo: qtdMin,
          unidadeMedida: unidadeMedida as (typeof UNIDADE_MEDIDA)[number],
          categoriaId: modalCategoriaId || null,
          fornecedorPadraoId: fornecedorPadraoId || null,
        });
        exibirFeedback(`"${nome.trim()}" atualizado com sucesso.`);
      } else {
        const novoProduto = await prodRepo.criar({
          nome: nome.trim(),
          descricao: descricaoProduto.trim() || undefined,
          codigoBarras: codigoBarras.trim() || undefined,
          precoCustoCentavos: custoCentavos,
          precoVendaCentavos: vendaCentavos,
          estoqueAtual: 0,
          estoqueMinimo: qtdMin,
          unidadeMedida: unidadeMedida as (typeof UNIDADE_MEDIDA)[number],
          categoriaId: modalCategoriaId || undefined,
          fornecedorPadraoId: fornecedorPadraoId || undefined,
          controlarEstoque: true,
        });

        if (qtdIni > 0) {
          await estRepo.registrarMovimentacao({
            produtoId: novoProduto.id,
            fornecedorId: fornecedorPadraoId || undefined,
            tipoMovimento: 'ENTRADA_COMPRA',
            quantidade: qtdIni,
            custoUnitarioCentavos: custoCentavos,
            motivo: 'Saldo de estoque inicial',
          });
        }
        exibirFeedback(`"${nome.trim()}" cadastrado no estoque.`);
      }

      setModalProdutoAberto(false);
      carregarProdutos();
    } catch (err: any) {
      Alert.alert('Erro ao salvar produto', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvarAjusteEstoque = async () => {
    if (!produtoAjuste) return;
    const qtd = parseFloat(qtdAjuste.replace(',', '.'));
    if (isNaN(qtd) || qtd <= 0) {
      Alert.alert('Validação', 'Informe uma quantidade válida e positiva.');
      return;
    }

    if (tipoOperacaoAjuste === 'SAIDA' && qtd > produtoAjuste.estoqueAtual) {
      Alert.alert(
        'Estoque Insuficiente',
        `Saldo atual: ${produtoAjuste.estoqueAtual} ${produtoAjuste.unidadeMedida}. Não é possível retirar ${qtd}.`,
      );
      return;
    }

    try {
      setSalvando(true);
      const estRepo = new EstoqueRepository(db);

      if (
        tipoOperacaoAjuste === 'ENTRADA' &&
        modoFinanceiroCompra === 'CONTA_PAGAR' &&
        (!vencimentoCompraValido || !vencimentoCompraYMD)
      ) {
        Alert.alert('Validação', 'Informe uma data de vencimento válida para a Conta a Pagar.');
        return;
      }

      const tipoMovimento =
        tipoOperacaoAjuste === 'ENTRADA' ? 'ENTRADA_COMPRA' : 'AJUSTE_NEGATIVO';

      await estRepo.registrarMovimentacao({
        produtoId: produtoAjuste.id,
        fornecedorId: tipoOperacaoAjuste === 'ENTRADA' ? fornecedorAjusteId ?? undefined : undefined,
        tipoMovimento,
        quantidade: qtd,
        custoUnitarioCentavos:
          tipoOperacaoAjuste === 'ENTRADA'
            ? custoAjusteCentavos
            : produtoAjuste.precoCustoCentavos,
        atualizarPrecoCustoProduto:
          tipoOperacaoAjuste === 'ENTRADA' && atualizarCustoCadastro,
        lancamentoFinanceiro:
          tipoOperacaoAjuste === 'ENTRADA'
            ? {
                modo: modoFinanceiroCompra,
                meioPagamentoId: meioCompraId ?? undefined,
                dataVencimentoYMD: vencimentoCompraYMD,
              }
            : undefined,
        motivo:
          motivoAjuste.trim() ||
          (tipoOperacaoAjuste === 'ENTRADA' ? 'Entrada manual' : 'Perda / Avaria'),
      });

      setModalAjusteAberto(false);
      setProdutoAjuste(null);
      exibirFeedback(
        tipoOperacaoAjuste === 'ENTRADA'
          ? `Entrada de ${qtd} ${produtoAjuste.unidadeMedida.toLowerCase()} registrada.`
          : `Baixa de ${qtd} ${produtoAjuste.unidadeMedida.toLowerCase()} registrada.`,
      );
      carregarProdutos();
    } catch (err: any) {
      Alert.alert('Erro no ajuste de estoque', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const produtosFiltrados = produtos;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Estoque"
        actionLabel="Novo"
        onAction={abrirModalNovo}
        noBorder
      />

      <View style={styles.toolbarWrap}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar produto..."
          onScanPress={() => setScannerContexto('BUSCA')}
        />

        <View style={styles.filtersRow}>
          <View style={filtroAberto === 'NIVEL' ? styles.filterExpanded : styles.filterHalf}>
            <SelectInput
              compact
              leftIcon={filtroNivel === 'TODOS' ? 'estoque' : 'estoque-critico'}
              value={filtroNivel}
              isOpen={filtroAberto === 'NIVEL'}
              onOpenChange={(open) => setFiltroAberto(open ? 'NIVEL' : null)}
              options={[
                { label: 'Todos', value: 'TODOS' },
                { label: `Baixo (${contagemGeral.qtdCriticos})`, value: 'CRITICO' },
                { label: `Zerado (${contagemGeral.qtdZerados})`, value: 'ZERADO' },
              ]}
              onSelect={(val) => setFiltroNivel(val as FiltroNivelEstoque)}
            />
          </View>

          {categorias.length > 0 ? (
            <View style={filtroAberto === 'CATEGORIA' ? styles.filterExpanded : styles.filterHalf}>
              <SelectInput
                compact
                leftIcon="categorias"
                value={categoriaFiltroId ?? ''}
                isOpen={filtroAberto === 'CATEGORIA'}
                onOpenChange={(open) => setFiltroAberto(open ? 'CATEGORIA' : null)}
                options={[
                  { label: 'Todas categorias', value: '' },
                  ...categorias.map((c) => ({
                    label: c.nome,
                    value: c.id,
                    color: c.corHex ?? undefined,
                  })),
                ]}
                onSelect={(val) => setCategoriaFiltroId(val === '' ? null : Number(val))}
              />
            </View>
          ) : null}
        </View>

        {feedbackBanner ? (
          <View
            style={[
              styles.feedbackBanner,
              { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
            ]}
          >
            <AppIcon name="confirmar" size={16} color={colors.success} accent={colors.success} />
            <Text style={[styles.feedbackBannerText, { color: colors.success }]}>
              {feedbackBanner}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Lista de Produtos com Barra Visual de Nível (Mockup 6 · Estoque) */}
      {loading ? (
        <LoadingState message="Carregando catálogo e saldos..." />
      ) : produtosFiltrados.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="estoque" size={32} color={colors.primary} accent={colors.accent} />}
          title={
            busca.trim() || categoriaFiltroId || filtroNivel !== 'TODOS'
              ? 'Nenhum produto encontrado'
              : 'Nenhum produto cadastrado'
          }
          description={
            busca.trim() || categoriaFiltroId || filtroNivel !== 'TODOS'
              ? 'Nenhum produto corresponde aos filtros selecionados.'
              : "Toque em '+ Novo' no topo para cadastrar os produtos da sua loja."
          }
        />
      ) : (
        <FlatList
          data={produtosFiltrados}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
          initialNumToRender={14}
          maxToRenderPerBatch={18}
          windowSize={7}
          removeClippedSubviews={true}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: tabBottomInset + 24 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const semEstoque = item.controlarEstoque && item.estoqueAtual <= 0;
            const isCritico =
              item.controlarEstoque && !semEstoque && item.estoqueAtual <= item.estoqueMinimo;

            const badgeBg = semEstoque
              ? colors.dangerSoft
              : isCritico
              ? colors.warningSoft
              : colors.primarySoft;

            const badgeColor = semEstoque
              ? colors.danger
              : isCritico
              ? colors.warning
              : colors.primary;

            return (
              <View
                style={[
                  styles.itemCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.itemTopRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                    </Text>
                    <Text style={[styles.itemMeta, TabularNums, { color: colors.textSecondary }]} numberOfLines={1}>
                      <Text style={{ color: colors.text, fontWeight: '700' }}>
                        {formatCentavosToBRL(item.precoVendaCentavos)}
                      </Text>
                      {item.categoriaNome ? ` · ${item.categoriaNome}` : ''}
                    </Text>
                  </View>

                  <View style={[styles.stockPill, { backgroundColor: badgeBg }]}>
                    <Text style={[styles.stockValue, TabularNums, { color: badgeColor }]} numberOfLines={1}>
                      {semEstoque
                        ? 'Sem estoque'
                        : `${item.estoqueAtual} ${item.unidadeMedida.toLowerCase()}`}
                    </Text>
                  </View>
                </View>

                {/* Ações Rápidas sem aperto */}
                <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.primarySoft }]}
                    activeOpacity={0.72}
                    onPress={() => abrirModalAjuste(item)}
                  >
                    <AppIcon name="compra" size={14} color={colors.primary} accent={colors.accent} />
                    <Text style={[styles.actionBtnText, { color: colors.primary }]} numberOfLines={1}>
                      Movimentar
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.backgroundElement }]}
                    activeOpacity={0.72}
                    onPress={() => abrirModalKardex(item)}
                  >
                    <AppIcon name="kardex" size={14} color={colors.text} accent={colors.accent} />
                    <Text style={[styles.actionBtnText, { color: colors.text }]} numberOfLines={1}>
                      Histórico
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionIconOnlyBtn, { backgroundColor: colors.backgroundElement }]}
                    activeOpacity={0.72}
                    onPress={() => abrirModalEditar(item)}
                    accessibilityLabel={`Editar ${item.nome}`}
                  >
                    <AppIcon name="editar" size={15} color={colors.text} accent={colors.accent} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionIconOnlyBtn, { backgroundColor: colors.dangerSoft }]}
                    activeOpacity={0.72}
                    onPress={() => confirmarExclusao(item)}
                    accessibilityLabel={`Excluir ${item.nome}`}
                  >
                    <AppIcon name="excluir" size={15} color={colors.danger} accent={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Modal: Novo ou Editar Produto */}
      <AppModal
        visible={modalProdutoAberto}
        onClose={() => setModalProdutoAberto(false)}
        title={produtoEditando ? 'Editar Produto' : 'Novo Produto'}
        subtitle={produtoEditando ? produtoEditando.nome : 'Catálogo de mercadorias'}
        closeOnBackdrop={false}
      >
        {/* Bloco 1: Essencial & Preços */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionCardTitle, { color: colors.text }]}>
            Essencial & Preços
          </Text>

          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nome do Produto *</Text>
          <TextInput
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
            ]}
            placeholder="Ex: Café Torrado 250g"
            placeholderTextColor={colors.textMuted}
            value={nome}
            onChangeText={setNome}
          />

          <View style={styles.twoCols}>
            <View style={styles.col}>
              <CurrencyInput
                label="Preço de Custo"
                centavos={custoCentavos}
                onChangeCentavos={setCustoCentavos}
              />
            </View>
            <View style={styles.col}>
              <CurrencyInput
                label="Preço de Venda"
                required
                centavos={vendaCentavos}
                onChangeCentavos={setVendaCentavos}
              />
            </View>
          </View>

          {vendaCentavos > 0 && custoCentavos > 0 ? (
            <View
              style={[
                styles.marginPreview,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
              ]}
            >
              <Text style={[styles.marginPreviewText, { color: colors.textSecondary }]}>
                Lucro bruto (markup +{formatBpsToPercentual(margemEstimada)} s/ custo)
              </Text>
              <Text style={[styles.marginPreviewVal, TabularNums, { color: colors.primary }]}>
                {formatCentavosToBRL(Math.max(0, vendaCentavos - custoCentavos))}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Bloco 2: Estoque */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionCardTitle, { color: colors.text }]}>
            Controle de Estoque
          </Text>

          <View style={styles.twoCols}>
            {!produtoEditando ? (
              <View style={styles.col}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Saldo Inicial</Text>
                <TextInput
                  style={[
                    styles.input,
                    TabularNums,
                    { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
                  ]}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  value={estoqueInicial}
                  onChangeText={setEstoqueInicial}
                  keyboardType="numeric"
                />
              </View>
            ) : null}

            <View style={styles.col}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Estoque Mínimo</Text>
              <TextInput
                style={[
                  styles.input,
                  TabularNums,
                  { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
                ]}
                placeholder="3"
                placeholderTextColor={colors.textMuted}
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
              { label: 'Mililitro (ML)', value: 'ML' },
              { label: 'Metro (M)', value: 'M' },
              { label: 'Caixa (CX)', value: 'CX' },
              { label: 'Pacote (PCT)', value: 'PCT' },
            ]}
            onSelect={(val) => setUnidadeMedida(String(val))}
          />
        </View>

        {/* Bloco 3: Mais detalhes recolhível */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setMostrarMaisDetalhesProduto((v) => !v)}
          style={[
            styles.moreDetailsToggle,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.moreDetailsToggleText, { color: colors.text }]}>
            Mais detalhes (código de barras, categoria, fornecedor)
          </Text>
          <ChevronDown
            size={16}
            color={colors.textSecondary}
            style={{ transform: [{ rotate: mostrarMaisDetalhesProduto ? '180deg' : '0deg' }] }}
          />
        </TouchableOpacity>

        {mostrarMaisDetalhesProduto ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.barcodeLabelRow}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginBottom: 0 }]}>
                Código de Barras
              </Text>
              <TouchableOpacity
                style={[styles.scanInlineBtn, { backgroundColor: colors.primarySoft }]}
                activeOpacity={0.72}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={abrirScannerNoCadastro}
              >
                <AppIcon name="scanner" size={15} color={colors.primary} accent={colors.accent} />
                <Text style={[styles.scanInlineBtnText, { color: colors.primary }]}>Ler código</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[
                styles.input,
                TabularNums,
                { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
              placeholder="Ex: 7891234567890"
              placeholderTextColor={colors.textMuted}
              value={codigoBarras}
              onChangeText={setCodigoBarras}
              keyboardType="numeric"
            />

            {categorias.length > 0 ? (
              <SelectInput
                label="Categoria"
                leftIcon="categorias"
                value={modalCategoriaId ?? ''}
                options={[
                  { label: 'Sem categoria', value: '' },
                  ...categorias.map((c) => ({
                    label: c.nome,
                    value: c.id,
                    color: c.corHex ?? undefined,
                  })),
                ]}
                onSelect={(val) => setModalCategoriaId(val === '' ? null : Number(val))}
              />
            ) : null}

            {fornecedores.length > 0 ? (
              <SelectInput
                label="Fornecedor Padrão (Opcional)"
                leftIcon="fornecedores"
                searchable
                value={fornecedorPadraoId ?? ''}
                options={[
                  { label: 'Sem fornecedor vinculado', value: '' },
                  ...fornecedores.map((f) => ({
                    label: f.nome,
                    value: f.id,
                  })),
                ]}
                onSelect={(val) => setFornecedorPadraoId(val === '' ? null : Number(val))}
              />
            ) : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Observação / Detalhes (Opcional)
            </Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border, marginBottom: 0 },
              ]}
              placeholder="Marca, tamanho, sabor ou onde fica guardado..."
              placeholderTextColor={colors.textMuted}
              value={descricaoProduto}
              onChangeText={setDescricaoProduto}
            />
          </View>
        ) : null}

        <View style={styles.modalActions}>
          <AppButton
            title={produtoEditando ? 'Salvar Alterações' : 'Cadastrar Produto'}
            onPress={salvarProduto}
            loading={salvando}
            variant="primary"
            size="lg"
          />
        </View>
      </AppModal>

      {/* Modal: Entrada ou Saída de Estoque */}
      <AppModal
        visible={modalAjusteAberto}
        onClose={() => setModalAjusteAberto(false)}
        title="Entrada ou Saída"
        subtitle={
          produtoAjuste
            ? `${produtoAjuste.nome} · Tem agora: ${produtoAjuste.estoqueAtual} ${produtoAjuste.unidadeMedida}`
            : undefined
        }
        closeOnBackdrop={false}
      >
        <SelectInput
          label="O que aconteceu?"
          required
          leftIcon="kardex"
          value={tipoOperacaoAjuste}
          options={[
            {
              label: 'Chegou mercadoria / Compra (+)',
              value: 'ENTRADA',
              subtitle: 'Soma no estoque atual',
            },
            {
              label: 'Saída / Perda / Uso próprio (−)',
              value: 'SAIDA',
              subtitle: 'Diminui do estoque atual',
            },
          ]}
          onSelect={(val) => {
            const op = val as 'ENTRADA' | 'SAIDA';
            setTipoOperacaoAjuste(op);
            setMotivoAjuste(op === 'ENTRADA' ? 'Reposição de compra' : 'Perda / Uso próprio');
          }}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Quantidade ({produtoAjuste?.unidadeMedida ?? 'UN'}) *
        </Text>
        <TextInput
          style={[
            styles.input,
            TabularNums,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: 5"
          placeholderTextColor={colors.textMuted}
          value={qtdAjuste}
          onChangeText={setQtdAjuste}
          keyboardType="numeric"
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Motivo ou observação (opcional)
        </Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Compra na distribuidora ou Embalagem rasgada"
          placeholderTextColor={colors.textMuted}
          value={motivoAjuste}
          onChangeText={setMotivoAjuste}
        />

        {tipoOperacaoAjuste === 'ENTRADA' ? (
          <View>
            <CurrencyInput
              label="Quanto custou cada unidade?"
              centavos={custoAjusteCentavos}
              onChangeCentavos={setCustoAjusteCentavos}
            />

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 12,
                borderRadius: Radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.backgroundElement,
                marginBottom: 14,
              }}
            >
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: colors.text, paddingRight: 10 }}>
                Salvar esse novo preço de custo no produto
              </Text>
              <Switch
                value={atualizarCustoCadastro}
                onValueChange={setAtualizarCustoCadastro}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
              />
            </View>

            {fornecedores.length > 0 ? (
              <SelectInput
                label="De qual fornecedor comprou? (opcional)"
                leftIcon="fornecedores"
                searchable
                value={fornecedorAjusteId ?? ''}
                options={[
                  { label: 'Não informar fornecedor', value: '' },
                  ...fornecedores.map((f) => ({
                    label: f.nome,
                    value: f.id,
                  })),
                ]}
                onSelect={(val) => setFornecedorAjusteId(val === '' ? null : Number(val))}
              />
            ) : null}

            <SelectInput
              label="Quer anotar esse gasto nas suas contas?"
              leftIcon="financeiro"
              value={modoFinanceiroCompra}
              options={[
                { label: 'Não, anotar só no estoque', value: 'NENHUM' },
                {
                  label: 'Sim, vou pagar depois (Contas a Pagar)',
                  value: 'CONTA_PAGAR',
                  subtitle: 'Cria uma conta para lembrar do vencimento',
                },
                {
                  label: 'Sim, já paguei agora (descontar do Caixa)',
                  value: 'CAIXA_AVISTA',
                  subtitle: 'Registra a saída direto no seu Caixa',
                },
              ]}
              onSelect={(val) =>
                setModoFinanceiroCompra(val as 'NENHUM' | 'CONTA_PAGAR' | 'CAIXA_AVISTA')
              }
            />

            {modoFinanceiroCompra === 'CONTA_PAGAR' ? (
              <DateInput
                label="Para que dia ficou o pagamento?"
                required
                showQuickPresets
                valueYMD={vencimentoCompraYMD}
                onChangeYMD={(ymd, ok) => {
                  setVencimentoCompraYMD(ymd);
                  setVencimentoCompraValido(ok);
                }}
              />
            ) : modoFinanceiroCompra === 'CAIXA_AVISTA' && meiosPagamento.length > 0 ? (
              <SelectInput
                label="Como você pagou essa compra?"
                leftIcon="meios-pagamento"
                value={meioCompraId}
                options={meiosPagamento.map((m) => ({
                  label: m.nome,
                  value: m.id,
                }))}
                onSelect={(val) => setMeioCompraId(Number(val))}
              />
            ) : null}
          </View>
        ) : null}

        <View style={styles.modalActions}>
          <AppButton
            title={
              tipoOperacaoAjuste === 'ENTRADA'
                ? 'Salvar Entrada (+)'
                : 'Salvar Baixa (−)'
            }
            onPress={salvarAjusteEstoque}
            loading={salvando}
            variant={tipoOperacaoAjuste === 'ENTRADA' ? 'primary' : 'danger'}
            size="lg"
          />
        </View>
      </AppModal>

      {/* Modal: Histórico do Produto */}
      <AppModal
        visible={modalKardexAberto}
        onClose={() => setModalKardexAberto(false)}
        title={produtoKardex?.nome ?? 'Histórico do Produto'}
        subtitle="Entradas e saídas deste item"
      >
        {produtoKardex ? (
          <View
            style={[
              styles.kardexHeroCard,
              { backgroundColor: colors.backgroundElement, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.kardexHeroLabel, { color: colors.textSecondary }]}>
              Quantidade atual
            </Text>
            <Text
              style={[
                styles.kardexHeroValue,
                TabularNums,
                {
                  color:
                    produtoKardex.estoqueAtual <= 0
                      ? colors.danger
                      : produtoKardex.estoqueAtual <= produtoKardex.estoqueMinimo
                      ? colors.warning
                      : colors.primary,
                },
              ]}
            >
              {produtoKardex.estoqueAtual} {produtoKardex.unidadeMedida.toLowerCase()}
            </Text>
            <Text style={[styles.kardexHeroMeta, { color: colors.textSecondary }]}>
              Mínimo {produtoKardex.estoqueMinimo} · Custo{' '}
              {formatCentavosToBRL(produtoKardex.precoCustoCentavos)}
            </Text>
          </View>
        ) : null}

        {carregandoKardex ? (
          <LoadingState message="Carregando histórico do produto..." />
        ) : movimentacoesKardex.length === 0 ? (
          <EmptyState
            icon={<AppIcon name="kardex" size={32} color={colors.primary} accent={colors.accent} />}
            title="Ainda sem movimentações"
            description="Toda entrada de mercadoria, venda ou baixa deste item fica anotada aqui."
          />
        ) : (
          <View style={styles.kardexList}>
            {movimentacoesKardex.map((mov) => {
              const isEntrada =
                mov.tipoMovimento === 'ENTRADA_COMPRA' ||
                mov.tipoMovimento === 'AJUSTE_POSITIVO' ||
                mov.tipoMovimento === 'ESTORNO';

              return (
                <View
                  key={mov.id}
                  style={[
                    styles.kardexRow,
                    { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.kardexTitle, { color: colors.text }]} numberOfLines={1}>
                      {mov.motivo || getTipoMovimentoLabel(mov.tipoMovimento)}
                    </Text>
                    <Text style={[styles.kardexDate, { color: colors.textSecondary }]}>
                      {getTipoMovimentoLabel(mov.tipoMovimento)} · {formatDateTimeBR(mov.createdAt)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.kardexQty,
                        TabularNums,
                        { color: isEntrada ? colors.success : colors.danger },
                      ]}
                    >
                      {isEntrada ? '+' : '−'}
                      {mov.quantidade}
                    </Text>
                    <Text style={[styles.kardexSaldo, TabularNums, { color: colors.textSecondary }]}>
                      {mov.saldoAnterior} → {mov.saldoPosterior}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </AppModal>

      <BarcodeScannerModal
        visible={scannerContexto !== null}
        onClose={fecharScanner}
        onScan={handleScanEstoque}
        title={scannerContexto === 'CADASTRO' ? 'Escanear Código do Produto' : 'Buscar por Código'}
        subtitle={
          scannerContexto === 'CADASTRO'
            ? 'Aponte a câmera para o código de barras da embalagem'
            : 'Aponte a câmera para achar o produto rapidinho'
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toolbarWrap: {
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 10,
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  filterHalf: {
    flex: 1,
    minWidth: '45%',
  },
  filterExpanded: {
    width: '100%',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  feedbackBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 10,
  },
  itemCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  itemName: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  itemMeta: {
    fontSize: 12.5,
    marginTop: 2,
  },
  stockPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    flexShrink: 0,
  },
  stockValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    borderRadius: Radius.sm,
    gap: 5,
  },
  actionIconOnlyBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  barcodeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  scanInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    gap: 5,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 12,
  },
  sectionCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  moreDetailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  moreDetailsToggleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    paddingRight: 8,
  },
  scanInlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 14,
  },
  twoCols: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  marginPreview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 14,
  },
  marginPreviewText: {
    fontSize: 12,
    fontWeight: '600',
  },
  marginPreviewVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  modalActions: {
    marginTop: 8,
  },
  kardexHeroCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    marginBottom: 14,
  },
  kardexHeroLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  kardexHeroValue: {
    fontSize: 30,
    fontWeight: '800',
    marginVertical: 4,
    letterSpacing: -0.6,
  },
  kardexHeroMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  kardexList: {
    gap: 8,
  },
  kardexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  kardexTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  kardexDate: {
    fontSize: 11,
    marginTop: 2,
  },
  kardexQty: {
    fontSize: 15,
    fontWeight: '800',
  },
  kardexSaldo: {
    fontSize: 11,
    marginTop: 2,
  },
});
