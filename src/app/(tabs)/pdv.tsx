import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Share,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Plus, Minus, ArrowRight, Share2, ChevronDown } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ProdutoRepository, type ProdutoComCategoria } from '@/repositories/produto.repository';
import { ServicoRepository, type ServicoComCategoria } from '@/repositories/servico.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import {
  VendaRepository,
  type VendaHistoricoItem,
  type VendaCompleta,
} from '@/repositories/venda.repository';
import type { MeioPagamento, Cliente, Categoria } from '@/database/types';
import {
  formatCentavosToBRL,
  calcularTaxaBps,
  formatBpsToPercentual,
} from '@/utils/currency';
import { formatDateTimeBR } from '@/utils/date';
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
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { BarcodeScannerModal } from '@/components/ui/barcode-scanner-modal';
import { NotificationService } from '@/services/notification.service';
import {
  AnimatedFloatingBar,
  FadeSlideIn,
  ScalePressable,
} from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { FileExportService } from '@/services/file-export.service';
import { usePdvDraftStore } from '@/stores/pdv-draft.store';

interface VendaConcluidaSnapshot {
  venda: VendaCompleta;
  trocoCentavos: number;
  meioNome: string;
  clienteNome: string;
}

interface ItemCarrinho {
  id: string;
  tipoItem: 'PRODUTO' | 'SERVICO';
  produtoId?: number;
  servicoId?: number;
  nome: string;
  unidadeMedida?: string;
  precoUnitarioCentavos: number;
  custoUnitarioCentavos: number;
  quantidade: number;
}

type AbaPdv = 'VENDER' | 'HISTORICO';
type TipoCatalogo = 'PRODUTO' | 'SERVICO';

export default function PdvScreen() {
  const db = useDatabase();
  const { isDark, colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();
  const setTotalItensDraft = usePdvDraftStore((s) => s.setTotalItensQtd);

  const [abaAtiva, setAbaAtiva] = useState<AbaPdv>('VENDER');
  const [tipoCatalogo, setTipoCatalogo] = useState<TipoCatalogo>('PRODUTO');
  const [filtroAberto, setFiltroAberto] = useState<'TIPO' | 'CATEGORIA' | null>(null);

  const [produtos, setProdutos] = useState<ProdutoComCategoria[]>([]);
  const [servicos, setServicos] = useState<ServicoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [categoriasServico, setCategoriasServico] = useState<Categoria[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [categoriaAtiva, setCategoriaAtiva] = useState<number | null>(null);
  const [categoriaServicoAtiva, setCategoriaServicoAtiva] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [loading, setLoading] = useState(true);

  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [modalCarrinhoVisivel, setModalCarrinhoVisivel] = useState(false);
  const [etapaCheckout, setEtapaCheckout] = useState<'FORM' | 'SUCESSO'>('FORM');
  const [ultimaVendaConcluida, setUltimaVendaConcluida] = useState<VendaConcluidaSnapshot | null>(null);
  const [mostrarMaisOpcoesCheckout, setMostrarMaisOpcoesCheckout] = useState(false);
  const [meioSelecionadoId, setMeioSelecionadoId] = useState<number | null>(null);
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<number | null>(null);
  const [parcelasFiado, setParcelasFiado] = useState(1);
  const [descontoCentavos, setDescontoCentavos] = useState(0);
  const [acrescimoCentavos, setAcrescimoCentavos] = useState(0);
  const [valorRecebidoCentavos, setValorRecebidoCentavos] = useState(0);
  const [salvando, setSalvando] = useState(false);

  const [historicoVendas, setHistoricoVendas] = useState<VendaHistoricoItem[]>([]);
  const [hasMoreProdutos, setHasMoreProdutos] = useState(false);
  const [hasMoreHistorico, setHasMoreHistorico] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [gerandoPdfVenda, setGerandoPdfVenda] = useState(false);
  const [refreshingHistorico, setRefreshingHistorico] = useState(false);
  const [vendaDetalhe, setVendaDetalhe] = useState<VendaCompleta | null>(null);
  const [modalDetalheVisivel, setModalDetalheVisivel] = useState(false);
  const [estornandoVenda, setEstornandoVenda] = useState(false);

  const [scannerVisivel, setScannerVisivel] = useState(false);
  const [scannerFeedback, setScannerFeedback] = useState<string | null>(null);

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

  const carregarAuxiliares = useCallback(async () => {
    try {
      const catRepo = new CategoriaRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);
      const cliRepo = new ClienteRepository(db);

      const [listaCatProd, listaCatServ, listaMeios, listaCli] = await Promise.all([
        catRepo.listar('PRODUTO'),
        catRepo.listar('SERVICO'),
        meioRepo.listar(true),
        cliRepo.listar({ limit: 350 }),
      ]);

      setCategorias(listaCatProd);
      setCategoriasServico(listaCatServ);
      setMeiosPagamento(listaMeios);
      setClientes(listaCli);

      if (listaMeios.length > 0) {
        setMeioSelecionadoId((prev) => {
          if (prev !== null) return prev;
          const preferencial =
            listaMeios.find((m) => m.tipo === 'PIX') ??
            listaMeios.find((m) => m.tipo === 'DINHEIRO') ??
            listaMeios[0];
          return preferencial.id;
        });
      }
    } catch (err) {
      console.error('[PDV] Erro ao carregar auxiliares:', err);
    }
  }, [db]);

  const carregarCatalogo = useCallback(async () => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const servRepo = new ServicoRepository(db);
      const vendaRepo = new VendaRepository(db);

      const [listaProd, listaServ, listaHist] = await Promise.all([
        prodRepo.listar({
          query: buscaDebounced,
          categoriaId: categoriaAtiva ?? undefined,
          limit: 80,
          offset: 0,
        }),
        servRepo.listar({
          query: buscaDebounced,
          categoriaId: categoriaServicoAtiva ?? undefined,
          limit: 200,
        }),
        vendaRepo.listarHistorico({ limit: 80, offset: 0 }),
      ]);

      setProdutos(listaProd);
      setHasMoreProdutos(listaProd.length === 80);
      setServicos(listaServ);
      setHistoricoVendas(listaHist);
      setHasMoreHistorico(listaHist.length === 80);
    } catch (err) {
      console.error('[PDV] Erro ao carregar catálogo:', err);
    } finally {
      setLoading(false);
      setRefreshingHistorico(false);
    }
  }, [db, buscaDebounced, categoriaAtiva, categoriaServicoAtiva]);

  useFocusEffect(
    useCallback(() => {
      carregarAuxiliares();
      carregarCatalogo();
    }, [carregarAuxiliares, carregarCatalogo]),
  );

  const carregarMaisProdutos = async () => {
    if (!hasMoreProdutos || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const prodRepo = new ProdutoRepository(db);
      const mais = await prodRepo.listar({
        query: buscaDebounced,
        categoriaId: categoriaAtiva ?? undefined,
        limit: 80,
        offset: produtos.length,
      });
      setProdutos((prev) => [...prev, ...mais]);
      setHasMoreProdutos(mais.length === 80);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  const carregarMaisHistorico = async () => {
    if (!hasMoreHistorico || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const vendaRepo = new VendaRepository(db);
      const mais = await vendaRepo.listarHistorico({
        limit: 80,
        offset: historicoVendas.length,
      });
      setHistoricoVendas((prev) => [...prev, ...mais]);
      setHasMoreHistorico(mais.length === 80);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefreshHistorico = () => {
    setRefreshingHistorico(true);
    carregarCatalogo();
  };

  const adicionarAoCarrinho = (produto: ProdutoComCategoria) => {
    const itemKey = `prod-${produto.id}`;
    setCarrinho((prev) => {
      const index = prev.findIndex((i) => i.id === itemKey);
      const qtdAtual = index >= 0 ? prev[index].quantidade : 0;
      if (produto.controlarEstoque && qtdAtual + 1 > produto.estoqueAtual) {
        Alert.alert(
          'Limite de Estoque',
          `O produto "${produto.nome}" possui apenas ${produto.estoqueAtual} ${produto.unidadeMedida} em estoque.`,
        );
        return prev;
      }
      if (index >= 0) {
        const novo = [...prev];
        novo[index] = { ...novo[index], quantidade: novo[index].quantidade + 1 };
        return novo;
      }
      return [
        ...prev,
        {
          id: itemKey,
          tipoItem: 'PRODUTO',
          produtoId: produto.id,
          nome: produto.nome,
          unidadeMedida: produto.unidadeMedida,
          precoUnitarioCentavos: produto.precoVendaCentavos,
          custoUnitarioCentavos: produto.precoCustoCentavos,
          quantidade: 1,
        },
      ];
    });
  };

  const adicionarServicoAoCarrinho = (servico: ServicoComCategoria) => {
    const itemKey = `serv-${servico.id}`;
    setCarrinho((prev) => {
      const index = prev.findIndex((i) => i.id === itemKey);
      if (index >= 0) {
        const novo = [...prev];
        novo[index] = { ...novo[index], quantidade: novo[index].quantidade + 1 };
        return novo;
      }
      return [
        ...prev,
        {
          id: itemKey,
          tipoItem: 'SERVICO',
          servicoId: servico.id,
          nome: servico.nome,
          unidadeMedida: 'UN',
          precoUnitarioCentavos: servico.valorPadraoCentavos,
          custoUnitarioCentavos: servico.custoEstimadoCentavos,
          quantidade: 1,
        },
      ];
    });
  };

  const alterarQuantidade = (itemKey: string, delta: number) => {
    setCarrinho((prev) =>
      prev
        .map((item) => {
          if (item.id === itemKey) {
            if (delta > 0 && item.tipoItem === 'PRODUTO' && item.produtoId) {
              const prod = produtos.find((p) => p.id === item.produtoId);
              if (prod && prod.controlarEstoque && item.quantidade + delta > prod.estoqueAtual) {
                Alert.alert(
                  'Limite de Estoque',
                  `Saldo disponível: ${prod.estoqueAtual} ${prod.unidadeMedida}.`,
                );
                return item;
              }
            }
            const novaQtd = item.quantidade + delta;
            return novaQtd > 0 ? { ...item, quantidade: novaQtd } : null;
          }
          return item;
        })
        .filter(Boolean) as ItemCarrinho[],
    );
  };

  const removerDoCarrinho = (itemKey: string) => {
    setCarrinho((prev) => prev.filter((i) => i.id !== itemKey));
  };

  const processarCodigoBarrasPdv = async (codigo: string) => {
    try {
      const prodRepo = new ProdutoRepository(db);
      const produto = await prodRepo.buscarPorCodigoOuBarras(codigo);

      if (produto) {
        setScannerFeedback(null);
        adicionarAoCarrinho(produto);
        setScannerVisivel(false);
      } else {
        setScannerFeedback(`Código "${codigo}" não cadastrado no estoque.`);
      }
    } catch (err: any) {
      setScannerFeedback(err.message ?? 'Não foi possível consultar o código.');
    }
  };

  const limparCarrinho = () => {
    setCarrinho([]);
    setDescontoCentavos(0);
    setAcrescimoCentavos(0);
    setValorRecebidoCentavos(0);
    setParcelasFiado(1);
    setClienteSelecionadoId(null);
    setMostrarMaisOpcoesCheckout(false);
  };

  const confirmarLimparCarrinho = () => {
    if (carrinho.length === 0) return;
    Alert.alert('Limpar Carrinho', 'Deseja remover todos os itens do carrinho?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar', style: 'destructive', onPress: limparCarrinho },
    ]);
  };

  const totalItensQtd = carrinho.reduce((sum, item) => sum + item.quantidade, 0);

  useEffect(() => {
    setTotalItensDraft(totalItensQtd);
  }, [setTotalItensDraft, totalItensQtd]);

  useEffect(() => {
    if (modalCarrinhoVisivel && etapaCheckout === 'FORM' && carrinho.length === 0) {
      setModalCarrinhoVisivel(false);
    }
  }, [modalCarrinhoVisivel, etapaCheckout, carrinho.length]);
  const subtotalCentavos = carrinho.reduce(
    (sum, item) => sum + item.quantidade * item.precoUnitarioCentavos,
    0,
  );
  const totalFinalCentavos = Math.max(
    0,
    subtotalCentavos - descontoCentavos + acrescimoCentavos,
  );

  const meioAtual = meiosPagamento.find((m) => m.id === meioSelecionadoId);
  const isDinheiro = meioAtual?.tipo === 'DINHEIRO';
  const isFiado = meioAtual?.tipo === 'FIADO';
  const permiteParcelar = Boolean(meioAtual?.permiteParcelamento || isFiado);
  const trocoCentavos = Math.max(0, valorRecebidoCentavos - totalFinalCentavos);

  const taxaEstimadaCentavos =
    !meioAtual || meioAtual.tipo === 'DINHEIRO' || meioAtual.tipo === 'PIX' || meioAtual.tipo === 'FIADO'
      ? 0
      : calcularTaxaBps(totalFinalCentavos, meioAtual.taxaPercentualBps) + meioAtual.taxaFixaCentavos;
  const liquidoEstimadoCentavos = Math.max(0, totalFinalCentavos - taxaEstimadaCentavos);

  const gravarRegistroVenda = async () => {
    if (!meioSelecionadoId) return;
    try {
      setSalvando(true);
      const vendaRepo = new VendaRepository(db);

      const hasProd = carrinho.some((i) => i.tipoItem === 'PRODUTO');
      const hasServ = carrinho.some((i) => i.tipoItem === 'SERVICO');
      const tipoOperacao = hasProd && hasServ ? 'MISTO' : hasServ ? 'SERVICO' : 'VENDA';

      const vendaCriada = await vendaRepo.criar({
        clienteId: clienteSelecionadoId ?? undefined,
        tipoOperacao,
        status: 'CONCLUIDO',
        descontoCentavos,
        acrescimoCentavos,
        itens: carrinho.map((item) => ({
          tipoItem: item.tipoItem,
          produtoId: item.produtoId,
          servicoId: item.servicoId,
          quantidade: item.quantidade,
          precoUnitarioCentavos: item.precoUnitarioCentavos,
          custoUnitarioCentavos: item.custoUnitarioCentavos,
          descricaoSnapshot: item.nome,
        })),
        pagamento: {
          meioPagamentoId: meioSelecionadoId,
          parcelas: permiteParcelar ? parcelasFiado : 1,
        },
      });

      const idsProdutosVendidos = carrinho
        .filter((i) => i.tipoItem === 'PRODUTO' && typeof i.produtoId === 'number')
        .map((i) => i.produtoId as number);

      const clienteEncontrado = clienteSelecionadoId
        ? clientes.find((c) => c.id === clienteSelecionadoId)
        : undefined;
      setUltimaVendaConcluida({
        venda: vendaCriada,
        trocoCentavos: isDinheiro ? trocoCentavos : 0,
        meioNome: meioAtual?.nome ?? 'Balcão',
        clienteNome: clienteEncontrado?.nome ?? 'Consumidor Balcão',
      });
      setEtapaCheckout('SUCESSO');
      limparCarrinho();
      carregarCatalogo();
      NotificationService.avaliarEventosPosOperacao(db, idsProdutosVendidos).catch(() => {});
    } catch (err: any) {
      Alert.alert('Erro ao Registrar Venda', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const finalizarVenda = async () => {
    if (carrinho.length === 0) {
      Alert.alert('Aviso', 'O carrinho está vazio.');
      return;
    }
    if (!meioSelecionadoId) {
      Alert.alert('Validação', 'Selecione a classificação / forma registrada.');
      return;
    }
    if (isFiado && !clienteSelecionadoId) {
      Alert.alert('Fiado Exige Cliente', 'Para registrar no fiado, selecione o cliente cadastrado.');
      return;
    }
    if (isDinheiro && valorRecebidoCentavos > 0 && valorRecebidoCentavos < totalFinalCentavos) {
      Alert.alert('Valor Insuficiente', 'O valor informado para cálculo de troco é menor que o total.');
      return;
    }

    // Verificação proativa de Limite de Crédito no Fiado
    if (isFiado && clienteSelecionadoId) {
      const cli = clientes.find((c) => c.id === clienteSelecionadoId);
      if (cli && cli.limiteFiadoCentavos > 0) {
        const cliRepo = new ClienteRepository(db);
        const saldoAtual = await cliRepo.obterSaldoDevedor(clienteSelecionadoId);
        const saldoProjetado = saldoAtual + totalFinalCentavos;

        if (saldoProjetado > cli.limiteFiadoCentavos) {
          Alert.alert(
            'Limite de Fiado Excedido',
            `O cliente "${cli.nome}" possui limite de ${formatCentavosToBRL(cli.limiteFiadoCentavos)}.\n\n` +
              `• Em aberto atual: ${formatCentavosToBRL(saldoAtual)}\n` +
              `• Nova operação: ${formatCentavosToBRL(totalFinalCentavos)}\n` +
              `• Total projetado: ${formatCentavosToBRL(saldoProjetado)}\n\n` +
              `Deseja registrar mesmo assim?`,
            [
              { text: 'Revisar', style: 'cancel' },
              {
                text: 'Registrar Mesmo Assim',
                style: 'destructive',
                onPress: gravarRegistroVenda,
              },
            ],
          );
          return;
        }
      }
    }

    await gravarRegistroVenda();
  };

  const abrirDetalheVenda = async (vendaId: number) => {
    try {
      const vendaRepo = new VendaRepository(db);
      const completa = await vendaRepo.buscarPorId(vendaId);
      if (completa) {
        setVendaDetalhe(completa);
        setModalDetalheVisivel(true);
      }
    } catch (err: any) {
      Alert.alert('Erro ao carregar venda', err.message ?? String(err));
    }
  };

  const confirmarEstornoVenda = () => {
    if (!vendaDetalhe) return;
    const codigo = vendaDetalhe.codigoRegistro ?? `REG-${String(vendaDetalhe.id).padStart(6, '0')}`;

    Alert.alert(
      'Estornar Venda',
      `Deseja realmente estornar a venda ${codigo}?\n\nOs produtos serão devolvidos ao estoque e os lançamentos financeiros revertidos.`,
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Sim, Estornar',
          style: 'destructive',
          onPress: async () => {
            try {
              setEstornandoVenda(true);
              const vendaRepo = new VendaRepository(db);
              await vendaRepo.cancelar(vendaDetalhe.id, 'Cancelamento solicitado no PDV');
              Alert.alert('Venda Estornada', `Registro ${codigo} revertido com sucesso.`);
              setModalDetalheVisivel(false);
              setVendaDetalhe(null);
              carregarCatalogo();
            } catch (err: any) {
              Alert.alert('Erro ao estornar venda', err.message ?? String(err));
            } finally {
              setEstornandoVenda(false);
            }
          },
        },
      ],
    );
  };

  const compartilharComprovante = async (vendaAlvo?: VendaCompleta) => {
    const venda = vendaAlvo ?? vendaDetalhe;
    if (!venda) return;
    try {
      const codigo = venda.codigoRegistro ?? `REG-${String(venda.id).padStart(6, '0')}`;
      const dataHora = formatDateTimeBR(venda.createdAt);

      let linhasItens = '';
      venda.itens.forEach((it) => {
        linhasItens += `${it.quantidade}x ${it.descricaoSnapshot} - ${formatCentavosToBRL(it.subtotalCentavos)}\n`;
      });

      const comprovanteTexto =
        `*COMPROVANTE DE VENDA*\n` +
        `Registro: ${codigo}\n` +
        `Data: ${dataHora}\n` +
        `--------------------------------\n` +
        `${linhasItens}` +
        `--------------------------------\n` +
        `Subtotal: ${formatCentavosToBRL(venda.subtotalCentavos)}\n` +
        (venda.descontoCentavos > 0
          ? `Desconto: - ${formatCentavosToBRL(venda.descontoCentavos)}\n`
          : '') +
        `*TOTAL: ${formatCentavosToBRL(venda.valorTotalCentavos)}*\n` +
        `Status: ${venda.status === 'CONCLUIDO' ? 'Concluída' : 'Estornada'}\n` +
        `--------------------------------\n` +
        `Obrigado pela preferência!`;

      await Share.share({
        message: comprovanteTexto,
        title: `Demonstrativo ${codigo}`,
      });
    } catch (err: any) {
      Alert.alert('Erro ao compartilhar', err.message ?? String(err));
    }
  };

  const gerarPdfComprovante = async (vendaAlvo?: VendaCompleta, trocoOpcional?: number) => {
    const venda = vendaAlvo ?? vendaDetalhe;
    if (!venda) return;
    try {
      setGerandoPdfVenda(true);
      const estab = await AppSettingsService.getAuthUser();
      const codigo =
        venda.codigoRegistro ?? `REG-${String(venda.id).padStart(6, '0')}`;
      const meioVenda = meiosPagamento.find((m) => m.id === venda.meioPagamentoId);
      const cliVenda = clientes.find((c) => c.id === venda.clienteId);

      const html = FileExportService.gerarHtmlDemonstrativoRegistro({
        estabelecimento: estab,
        tituloDocumento: 'Demonstrativo de Venda',
        codigo,
        statusLabel: venda.status === 'CONCLUIDO' ? 'Concluída' : 'Estornada',
        dataHora: formatDateTimeBR(venda.createdAt),
        clienteNome: cliVenda?.nome ?? 'Consumidor Balcão',
        formaRegistro: meioVenda
          ? `${meioVenda.nome}${venda.parcelas > 1 ? ` (${venda.parcelas}x)` : ''}`
          : undefined,
        observacoes: venda.observacoes,
        itens: venda.itens.map((it) => ({
          descricao: it.descricaoSnapshot,
          quantidade: it.quantidade,
          precoUnitarioCentavos: it.precoUnitarioCentavos,
          descontoItemCentavos: it.descontoItemCentavos,
          subtotalCentavos: it.subtotalCentavos,
        })),
        subtotalCentavos: venda.subtotalCentavos,
        descontoCentavos: venda.descontoCentavos,
        acrescimoCentavos: venda.acrescimoCentavos,
        valorTotalCentavos: venda.valorTotalCentavos,
        trocoCentavos: trocoOpcional,
      });

      await FileExportService.gerarECompartilharPdf({
        nomeArquivo: `Demonstrativo_${codigo}.pdf`,
        html,
        tituloDialogo: `Demonstrativo ${codigo}`,
      });
    } catch (err: any) {
      Alert.alert('Demonstrativo PDF', err.message ?? String(err));
    } finally {
      setGerandoPdfVenda(false);
    }
  };

  const categoriasAtuais = tipoCatalogo === 'PRODUTO' ? categorias : categoriasServico;
  const categoriaFiltroAtual =
    tipoCatalogo === 'PRODUTO' ? categoriaAtiva : categoriaServicoAtiva;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={abaAtiva === 'VENDER' ? 'Vender' : 'Histórico de Vendas'}
        noBorder
        rightElement={
          <ScalePressable
            activeScale={0.94}
            style={[
              styles.historySwitchPill,
              {
                backgroundColor: abaAtiva === 'HISTORICO' ? colors.primarySoft : colors.card,
                borderColor: abaAtiva === 'HISTORICO' ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setAbaAtiva((prev) => (prev === 'VENDER' ? 'HISTORICO' : 'VENDER'))}
          >
            <AppIcon
              name={abaAtiva === 'HISTORICO' ? 'pdv' : 'auditoria'}
              size={15}
              color={abaAtiva === 'HISTORICO' ? colors.primary : colors.text}
              accent={colors.accent}
            />
            <Text
              style={[
                styles.historySwitchText,
                { color: abaAtiva === 'HISTORICO' ? colors.primary : colors.text },
              ]}
              numberOfLines={1}
            >
              {abaAtiva === 'HISTORICO'
                ? totalItensQtd > 0
                  ? `Voltar à venda (${totalItensQtd})`
                  : 'Vender'
                : 'Histórico'}
            </Text>
          </ScalePressable>
        }
      />

      {abaAtiva === 'VENDER' ? (
        <>
          <View style={styles.toolbarWrap}>
            <SearchToolbar
              value={busca}
              onChangeText={setBusca}
              placeholder={
                tipoCatalogo === 'PRODUTO'
                  ? 'Buscar produto...'
                  : 'Buscar serviço...'
              }
              onScanPress={
                tipoCatalogo === 'PRODUTO'
                  ? () => {
                      setScannerFeedback(null);
                      setScannerVisivel(true);
                    }
                  : undefined
              }
            />

            <View style={styles.filtersRow}>
              <View style={filtroAberto === 'TIPO' ? styles.filterExpanded : styles.filterHalf}>
                <SelectInput
                  compact
                  leftIcon={tipoCatalogo === 'PRODUTO' ? 'produtos' : 'servicos'}
                  value={tipoCatalogo}
                  isOpen={filtroAberto === 'TIPO'}
                  onOpenChange={(open) => setFiltroAberto(open ? 'TIPO' : null)}
                  options={[
                    { label: 'Produtos', value: 'PRODUTO' },
                    { label: 'Serviços', value: 'SERVICO' },
                  ]}
                  onSelect={(val) => setTipoCatalogo(val as TipoCatalogo)}
                />
              </View>

              {categoriasAtuais.length > 0 ? (
                <View style={filtroAberto === 'CATEGORIA' ? styles.filterExpanded : styles.filterHalf}>
                  <SelectInput
                    compact
                    leftIcon="categorias"
                    value={categoriaFiltroAtual ?? ''}
                    isOpen={filtroAberto === 'CATEGORIA'}
                    onOpenChange={(open) => setFiltroAberto(open ? 'CATEGORIA' : null)}
                    options={[
                      { label: 'Todas categorias', value: '' },
                      ...categoriasAtuais.map((cat) => ({
                        label: cat.nome,
                        value: cat.id,
                        color: cat.corHex ?? undefined,
                      })),
                    ]}
                    onSelect={(val) => {
                      const parsed = val === '' ? null : Number(val);
                      if (tipoCatalogo === 'PRODUTO') {
                        setCategoriaAtiva(parsed);
                      } else {
                        setCategoriaServicoAtiva(parsed);
                      }
                    }}
                  />
                </View>
              ) : null}
            </View>
          </View>

          {/* Vitrine em Grade 2 Colunas */}
          {loading ? (
            <LoadingState message="Carregando vitrine do balcão..." />
          ) : tipoCatalogo === 'PRODUTO' ? (
            produtos.length === 0 ? (
              <EmptyState
                icon={<AppIcon name="produtos" size={32} color={colors.primary} accent={colors.accent} />}
                title={busca.trim() || categoriaAtiva ? 'Nenhum produto encontrado' : 'Catálogo vazio'}
                description={
                  busca.trim() || categoriaAtiva
                    ? 'Nenhum item corresponde à busca ou categoria selecionada.'
                    : 'Cadastre produtos na aba Estoque para iniciar vendas rápidas no balcão.'
                }
              />
            ) : (
              <FlatList
                data={produtos}
                keyExtractor={(item) => String(item.id)}
                numColumns={2}
                onEndReached={carregarMaisProdutos}
                onEndReachedThreshold={0.4}
                initialNumToRender={16}
                maxToRenderPerBatch={20}
                windowSize={7}
                removeClippedSubviews={true}
                contentContainerStyle={[
                  styles.catalogGrid,
                  { paddingBottom: carrinho.length > 0 ? 104 : 24 },
                ]}
                columnWrapperStyle={styles.columnWrapper}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const itemKey = `prod-${item.id}`;
                  const itemNoCarrinho = carrinho.find((i) => i.id === itemKey);
                  const qtdCarrinho = itemNoCarrinho ? itemNoCarrinho.quantidade : 0;
                  const estoqueBaixo = item.controlarEstoque && item.estoqueAtual <= item.estoqueMinimo;
                  const semEstoque = item.controlarEstoque && item.estoqueAtual <= 0;

                  return (
                    <View
                      style={[
                        styles.productCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: qtdCarrinho > 0 ? colors.primary : colors.border,
                          borderWidth: qtdCarrinho > 0 ? 1.5 : 1,
                          opacity: semEstoque && qtdCarrinho === 0 ? 0.58 : 1,
                        },
                        Shadows.card,
                      ]}
                    >
                      {qtdCarrinho > 0 ? (
                        <>
                          <TouchableOpacity
                            activeOpacity={0.78}
                            disabled={semEstoque && qtdCarrinho === 0}
                            onPress={() => adicionarAoCarrinho(item)}
                            style={styles.cardHeaderPressable}
                          >
                            <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                              {item.nome}
                            </Text>
                            <Text
                              style={[styles.productPrice, TabularNums, { color: colors.text }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                            >
                              {formatCentavosToBRL(item.precoVendaCentavos)}
                            </Text>
                          </TouchableOpacity>

                          <View style={styles.productFooter}>
                            <View style={[styles.cardStepperFull, { backgroundColor: colors.primarySoft }]}>
                              <TouchableOpacity
                                style={[
                                  styles.stepperBtn,
                                  { backgroundColor: colors.card, borderColor: colors.border },
                                ]}
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                onPress={() => alterarQuantidade(itemKey, -1)}
                              >
                                <Minus size={14} color={colors.primary} strokeWidth={2.5} />
                              </TouchableOpacity>

                              <Text style={[styles.stepperQtyText, TabularNums, { color: colors.primary }]}>
                                {qtdCarrinho}
                              </Text>

                              <TouchableOpacity
                                style={[
                                  styles.stepperBtn,
                                  { backgroundColor: colors.primary, borderColor: colors.primary },
                                ]}
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                onPress={() => adicionarAoCarrinho(item)}
                              >
                                <Plus size={14} color={colors.onPrimary} strokeWidth={2.5} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </>
                      ) : (
                        <TouchableOpacity
                          activeOpacity={0.78}
                          disabled={semEstoque}
                          onPress={() => adicionarAoCarrinho(item)}
                          style={styles.cardFullPressable}
                        >
                          <View style={styles.cardHeaderPressable}>
                            <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                              {item.nome}
                            </Text>
                            <Text
                              style={[styles.productPrice, TabularNums, { color: colors.text }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                            >
                              {formatCentavosToBRL(item.precoVendaCentavos)}
                            </Text>
                          </View>

                          <View style={styles.productFooter}>
                            <Text
                              style={[
                                styles.productStock,
                                {
                                  color: semEstoque
                                    ? colors.danger
                                    : estoqueBaixo
                                    ? colors.warning
                                    : colors.textMuted,
                                  fontWeight: semEstoque || estoqueBaixo ? '700' : '500',
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {semEstoque ? 'Sem estoque' : `${item.estoqueAtual} ${item.unidadeMedida.toLowerCase()}`}
                            </Text>

                            <View style={[styles.addBtnCircle, { backgroundColor: colors.primarySoft }]}>
                              <Plus size={15} color={colors.primary} strokeWidth={2.5} />
                            </View>
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                }}
              />
            )
          ) : servicos.length === 0 ? (
            <EmptyState
              icon={<AppIcon name="servicos" size={32} color={colors.primary} accent={colors.accent} />}
              title={busca.trim() || categoriaServicoAtiva ? 'Nenhum serviço encontrado' : 'Sem serviços cadastrados'}
              description="Cadastre serviços e mão de obra na aba Mais para incluí-los nas vendas."
            />
          ) : (
            <FlatList
              data={servicos}
              keyExtractor={(item) => String(item.id)}
              numColumns={2}
              contentContainerStyle={[
                styles.catalogGrid,
                { paddingBottom: carrinho.length > 0 ? 104 : 24 },
              ]}
              columnWrapperStyle={styles.columnWrapper}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const itemKey = `serv-${item.id}`;
                const itemNoCarrinho = carrinho.find((i) => i.id === itemKey);
                const qtdCarrinho = itemNoCarrinho ? itemNoCarrinho.quantidade : 0;

                return (
                  <View
                    style={[
                      styles.productCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: qtdCarrinho > 0 ? colors.primary : colors.border,
                        borderWidth: qtdCarrinho > 0 ? 1.5 : 1,
                      },
                      Shadows.card,
                    ]}
                  >
                    {qtdCarrinho > 0 ? (
                      <>
                        <TouchableOpacity
                          activeOpacity={0.78}
                          onPress={() => adicionarServicoAoCarrinho(item)}
                          style={styles.cardHeaderPressable}
                        >
                          <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                            {item.nome}
                          </Text>
                          <Text
                            style={[styles.productPrice, TabularNums, { color: colors.text }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            {formatCentavosToBRL(item.valorPadraoCentavos)}
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.productFooter}>
                          <View style={[styles.cardStepperFull, { backgroundColor: colors.primarySoft }]}>
                            <TouchableOpacity
                              style={[
                                styles.stepperBtn,
                                { backgroundColor: colors.card, borderColor: colors.border },
                              ]}
                              activeOpacity={0.7}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              onPress={() => alterarQuantidade(itemKey, -1)}
                            >
                              <Minus size={14} color={colors.primary} strokeWidth={2.5} />
                            </TouchableOpacity>

                            <Text style={[styles.stepperQtyText, TabularNums, { color: colors.primary }]}>
                              {qtdCarrinho}
                            </Text>

                            <TouchableOpacity
                              style={[
                                styles.stepperBtn,
                                { backgroundColor: colors.primary, borderColor: colors.primary },
                              ]}
                              activeOpacity={0.7}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              onPress={() => adicionarServicoAoCarrinho(item)}
                            >
                              <Plus size={14} color={colors.onPrimary} strokeWidth={2.5} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      </>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.78}
                        onPress={() => adicionarServicoAoCarrinho(item)}
                        style={styles.cardFullPressable}
                      >
                        <View style={styles.cardHeaderPressable}>
                          <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                            {item.nome}
                          </Text>
                          <Text
                            style={[styles.productPrice, TabularNums, { color: colors.text }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            {formatCentavosToBRL(item.valorPadraoCentavos)}
                          </Text>
                        </View>

                        <View style={styles.productFooter}>
                          <Text style={[styles.productStock, { color: colors.textMuted }]} numberOfLines={1}>
                            {item.garantiaDias > 0 ? `${item.garantiaDias}d garantia` : 'Serviço'}
                          </Text>

                          <View style={[styles.addBtnCircle, { backgroundColor: colors.primarySoft }]}>
                            <Plus size={15} color={colors.primary} strokeWidth={2.5} />
                          </View>
                        </View>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* Barra Flutuante Cápsula de Carrinho (Fiel ao mockup 3 · PDV) */}
          {carrinho.length > 0 ? (
            <AnimatedFloatingBar
              pulseKey={`${totalItensQtd}-${totalFinalCentavos}`}
              style={[styles.floatingCartWrap, { bottom: 14 }]}
            >
              <ScalePressable
                activeScale={0.975}
                onPress={() => {
                  setEtapaCheckout('FORM');
                  setModalCarrinhoVisivel(true);
                }}
                style={[
                  styles.floatingCartBar,
                  {
                    backgroundColor: isDark ? colors.heroBackground : colors.primary,
                    borderColor: isDark ? colors.primaryBorder : colors.primary,
                  },
                  Shadows.floating,
                ]}
              >
                <View style={styles.floatingCartLeft}>
                  <Text
                    style={[
                      styles.floatingCartQty,
                      { color: isDark ? colors.textSecondary : colors.onPrimary },
                    ]}
                    numberOfLines={1}
                  >
                    {totalItensQtd} {totalItensQtd === 1 ? 'item' : 'itens'}
                  </Text>
                  <Text
                    style={[
                      styles.floatingCartTotal,
                      TabularNums,
                      { color: isDark ? colors.text : colors.onPrimary },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {formatCentavosToBRL(totalFinalCentavos)}
                  </Text>
                </View>

                <View
                  style={[
                    styles.floatingCheckoutBtn,
                    { backgroundColor: isDark ? colors.primary : colors.card },
                  ]}
                >
                  <Text
                    style={[
                      styles.floatingCheckoutBtnText,
                      { color: isDark ? colors.onPrimary : colors.primary },
                    ]}
                    numberOfLines={1}
                  >
                    Avançar
                  </Text>
                  <ArrowRight
                    size={15}
                    color={isDark ? colors.onPrimary : colors.primary}
                    strokeWidth={2.5}
                  />
                </View>
              </ScalePressable>
            </AnimatedFloatingBar>
          ) : null}
        </>
      ) : (
        /* Histórico de Vendas Realizadas */
        <FadeSlideIn duration={200} distance={10} style={styles.historyContainer}>
          {loading ? (
            <LoadingState message="Carregando histórico de vendas..." />
          ) : historicoVendas.length === 0 ? (
            <EmptyState
              icon={<AppIcon name="venda" size={32} color={colors.primary} accent={colors.accent} />}
              title="Nenhuma venda registrada"
              description="As vendas realizadas no PDV aparecerão aqui com comprovante e opção de estorno."
            />
          ) : (
            <FlatList
              data={historicoVendas}
              keyExtractor={(item) => String(item.id)}
              onEndReached={carregarMaisHistorico}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={refreshingHistorico}
                  onRefresh={onRefreshHistorico}
                  tintColor={colors.primary}
                />
              }
              contentContainerStyle={[styles.historyList, { paddingBottom: tabBottomInset + 24 }]}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isConcluido = item.status === 'CONCLUIDO';
                const nomeExibido =
                  item.clienteNome && item.clienteNome !== 'Consumidor Balcão'
                    ? item.clienteNome
                    : 'Venda de balcão';

                return (
                  <TouchableOpacity
                    style={[
                      styles.historyCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      Shadows.card,
                    ]}
                    activeOpacity={0.75}
                    onPress={() => abrirDetalheVenda(item.id)}
                  >
                    <View style={styles.historyCardHeader}>
                      <Text
                        style={[styles.historyCode, { color: colors.text, flex: 1, paddingRight: 8 }]}
                        numberOfLines={1}
                      >
                        {nomeExibido}
                      </Text>

                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: isConcluido ? colors.successSoft : colors.dangerSoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            { color: isConcluido ? colors.success : colors.danger },
                          ]}
                          numberOfLines={1}
                        >
                          {isConcluido ? 'Concluída' : 'Cancelada'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.historyFooterRow}>
                      <Text
                        style={[styles.historyMetaText, { color: colors.textSecondary, flex: 1, marginBottom: 0 }]}
                        numberOfLines={1}
                      >
                        {item.meioPagamentoNome} · {formatDateTimeBR(item.createdAt)}
                      </Text>

                      <Text
                        style={[
                          styles.historyTotal,
                          TabularNums,
                          {
                            color: isConcluido ? colors.text : colors.danger,
                            textDecorationLine: isConcluido ? 'none' : 'line-through',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {formatCentavosToBRL(item.valorTotalCentavos)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </FadeSlideIn>
      )}

      {/* Modal de Fechamento / Registro da Venda */}
      <AppModal
        visible={modalCarrinhoVisivel}
        onClose={() => {
          setModalCarrinhoVisivel(false);
          setEtapaCheckout('FORM');
        }}
        title={etapaCheckout === 'SUCESSO' ? 'Venda Registrada' : 'Fechar Venda'}
        subtitle={
          etapaCheckout === 'SUCESSO'
            ? ultimaVendaConcluida?.venda.codigoRegistro ?? undefined
            : `${totalItensQtd} ${totalItensQtd === 1 ? 'item na cesta' : 'itens na cesta'}`
        }
        closeOnBackdrop={etapaCheckout === 'SUCESSO'}
        footer={
          etapaCheckout === 'FORM' ? (
            <View style={styles.checkoutFooterWrap}>
              <View style={styles.checkoutFooterTotalCol}>
                <Text style={[styles.checkoutFooterLabel, { color: colors.textSecondary }]}>
                  Total
                </Text>
                <Text
                  style={[styles.checkoutFooterTotal, TabularNums, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatCentavosToBRL(totalFinalCentavos)}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  title="Concluir Venda"
                  onPress={finalizarVenda}
                  loading={salvando}
                  variant="primary"
                  size="lg"
                />
              </View>
            </View>
          ) : undefined
        }
      >
        {etapaCheckout === 'SUCESSO' && ultimaVendaConcluida ? (
          <View>
            <View
              style={[
                styles.successHeroBox,
                { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
              ]}
            >
              <View style={[styles.successIconCircle, { backgroundColor: colors.success }]}>
                <AppIcon name="confirmar" size={24} color="#FFFFFF" accent="#FFFFFF" strokeWidth={2.6} />
              </View>
              <Text style={[styles.successHeroTitle, { color: colors.success }]}>
                Operação registrada com sucesso!
              </Text>
              <Text style={[styles.successHeroAmount, TabularNums, { color: colors.text }]}>
                {formatCentavosToBRL(ultimaVendaConcluida.venda.valorTotalCentavos)}
              </Text>
              <Text style={[styles.successHeroMeta, { color: colors.textSecondary }]}>
                {ultimaVendaConcluida.meioNome} · {ultimaVendaConcluida.clienteNome}
              </Text>
            </View>

            {ultimaVendaConcluida.trocoCentavos > 0 ? (
              <View
                style={[
                  styles.trocoBanner,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
                ]}
              >
                <Text style={[styles.trocoLabel, { color: colors.primary }]}>
                  Troco a devolver ao cliente
                </Text>
                <Text style={[styles.trocoValue, TabularNums, { color: colors.primary }]}>
                  {formatCentavosToBRL(ultimaVendaConcluida.trocoCentavos)}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <AppButton
                title="Compartilhar Comprovante (PDF)"
                onPress={() =>
                  gerarPdfComprovante(
                    ultimaVendaConcluida.venda,
                    ultimaVendaConcluida.trocoCentavos,
                  )
                }
                loading={gerandoPdfVenda}
                variant="primary"
                size="lg"
                icon={
                  <AppIcon
                    name="auditoria"
                    size={16}
                    color={colors.onPrimary}
                    accent={colors.onPrimary}
                  />
                }
              />

              <AppButton
                title="Enviar por Texto"
                onPress={() => compartilharComprovante(ultimaVendaConcluida.venda)}
                variant="outline"
                size="md"
                icon={<Share2 size={15} color={colors.primary} strokeWidth={2.2} />}
              />

              <AppButton
                title="Nova Venda"
                onPress={() => {
                  setModalCarrinhoVisivel(false);
                  setEtapaCheckout('FORM');
                  setUltimaVendaConcluida(null);
                }}
                variant="secondary"
                size="md"
              />
            </View>
          </View>
        ) : (
          <View>
            {/* Total em Destaque no Topo */}
            <View
              style={[
                styles.checkoutHero,
                { backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.checkoutHeroLabel, { color: colors.textSecondary }]}>
                Total da venda
              </Text>
              <Text style={[styles.checkoutHeroValue, TabularNums, { color: colors.text }]}>
                {formatCentavosToBRL(totalFinalCentavos)}
              </Text>
              {taxaEstimadaCentavos > 0 ? (
                <Text style={[styles.checkoutFeeHint, { color: colors.textSecondary }]}>
                  Valor que sobra após a taxa ({formatBpsToPercentual(meioAtual?.taxaPercentualBps)}):{' '}
                  {formatCentavosToBRL(liquidoEstimadoCentavos)}
                </Text>
              ) : null}
            </View>

            {/* Itens compactos no carrinho */}
            <View style={styles.cartHeaderBar}>
              <Text style={[styles.cartHeaderTitle, { color: colors.textSecondary }]}>
                Resumo dos Itens ({carrinho.length})
              </Text>
              <TouchableOpacity
                style={styles.clearCartBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={confirmarLimparCarrinho}
              >
                <AppIcon name="excluir" size={14} color={colors.danger} accent={colors.danger} />
                <Text style={[styles.clearCartText, { color: colors.danger }]}>Limpar</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.cartItemsContainer}>
              {carrinho.map((item) => (
                <View key={item.id} style={[styles.cartRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.cartRowInfo}>
                    <Text style={[styles.cartRowName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                    </Text>
                    <Text
                      style={[styles.cartRowUnitPrice, TabularNums, { color: colors.textSecondary }]}
                    >
                      {formatCentavosToBRL(item.precoUnitarioCentavos)} un.
                    </Text>
                  </View>

                  <View style={styles.qtyControlBox}>
                    <TouchableOpacity
                      style={[
                        styles.qtyBtn,
                        { borderColor: colors.border, backgroundColor: colors.backgroundElement },
                      ]}
                      activeOpacity={0.7}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      onPress={() => alterarQuantidade(item.id, -1)}
                    >
                      <Minus size={14} color={colors.text} strokeWidth={2.4} />
                    </TouchableOpacity>

                    <Text style={[styles.qtyText, TabularNums, { color: colors.text }]}>
                      {item.quantidade}
                    </Text>

                    <TouchableOpacity
                      style={[
                        styles.qtyBtn,
                        { borderColor: colors.border, backgroundColor: colors.backgroundElement },
                      ]}
                      activeOpacity={0.7}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      onPress={() => alterarQuantidade(item.id, 1)}
                    >
                      <Plus size={14} color={colors.text} strokeWidth={2.4} />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.cartRowTotal, TabularNums, { color: colors.text }]}>
                    {formatCentavosToBRL(item.quantidade * item.precoUnitarioCentavos)}
                  </Text>

                  <TouchableOpacity
                    style={styles.cartRowDelete}
                    activeOpacity={0.7}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    onPress={() => removerDoCarrinho(item.id)}
                  >
                    <AppIcon name="fechar" size={15} color={colors.danger} accent={colors.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {/* Como foi pago */}
            <SelectInput
              label="Forma de pagamento"
              required
              leftIcon="meios-pagamento"
              value={meioSelecionadoId}
              options={meiosPagamento.map((meio) => ({
                label: meio.nome,
                value: meio.id,
                subtitle:
                  meio.taxaPercentualBps > 0
                    ? `Taxa ${formatBpsToPercentual(meio.taxaPercentualBps)}`
                    : undefined,
              }))}
              onSelect={(val) => setMeioSelecionadoId(Number(val))}
            />

            {/* Calculadora de Troco em Dinheiro */}
            {isDinheiro ? (
              <View>
                <CurrencyInput
                  label="Valor recebido em dinheiro"
                  large
                  centavos={valorRecebidoCentavos}
                  onChangeCentavos={setValorRecebidoCentavos}
                />

                <View style={styles.cedulasRow}>
                  {[
                    { label: 'Exato', valor: totalFinalCentavos },
                    { label: 'R$ 20', valor: 2000 },
                    { label: 'R$ 50', valor: 5000 },
                    { label: 'R$ 100', valor: 10000 },
                    { label: 'R$ 200', valor: 20000 },
                  ].map((cedula) => (
                    <TouchableOpacity
                      key={cedula.label}
                      activeOpacity={0.75}
                      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                      onPress={() => setValorRecebidoCentavos(cedula.valor)}
                      style={[
                        styles.cedulaBtn,
                        {
                          backgroundColor:
                            valorRecebidoCentavos === cedula.valor
                              ? colors.primarySoft
                              : colors.backgroundElement,
                          borderColor:
                            valorRecebidoCentavos === cedula.valor
                              ? colors.primary
                              : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cedulaBtnText,
                          TabularNums,
                          {
                            color:
                              valorRecebidoCentavos === cedula.valor
                                ? colors.primary
                                : colors.text,
                          },
                        ]}
                      >
                        {cedula.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {valorRecebidoCentavos > 0 ? (
                  <View
                    style={[
                      styles.trocoBanner,
                      {
                        backgroundColor:
                          valorRecebidoCentavos >= totalFinalCentavos
                            ? colors.successSoft
                            : colors.dangerSoft,
                        borderColor:
                          valorRecebidoCentavos >= totalFinalCentavos
                            ? colors.successBorder
                            : colors.dangerBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.trocoLabel,
                        {
                          color:
                            valorRecebidoCentavos >= totalFinalCentavos
                              ? colors.success
                              : colors.danger,
                        },
                      ]}
                    >
                      Troco a devolver
                    </Text>
                    <Text
                      style={[
                        styles.trocoValue,
                        TabularNums,
                        {
                          color:
                            valorRecebidoCentavos >= totalFinalCentavos
                              ? colors.success
                              : colors.danger,
                        },
                      ]}
                    >
                      {valorRecebidoCentavos >= totalFinalCentavos
                        ? formatCentavosToBRL(trocoCentavos)
                        : 'Insuficiente'}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Cliente obrigatório quando Fiado */}
            {isFiado ? (
              <SelectInput
                label="Qual cliente vai pagar depois?"
                required
                leftIcon="clientes"
                value={clienteSelecionadoId ?? 0}
                searchable
                options={[
                  { label: 'Selecione um cliente...', value: 0 },
                  ...clientes.map((cli) => ({
                    label: cli.nome,
                    value: cli.id,
                    subtitle:
                      cli.limiteFiadoCentavos > 0
                        ? `Limite de fiado: ${formatCentavosToBRL(cli.limiteFiadoCentavos)}`
                        : undefined,
                  })),
                ]}
                onSelect={(val) => setClienteSelecionadoId(val === 0 ? null : Number(val))}
              />
            ) : null}

            {permiteParcelar ? (
              <SelectInput
                label="Dividido em quantas vezes?"
                leftIcon="vencimentos"
                value={parcelasFiado}
                options={[1, 2, 3, 4, 6, 10, 12]
                  .filter((n) => n === 1 || Math.round(totalFinalCentavos / n) >= 500)
                  .map((n) => ({
                    label: `${n}x de ${formatCentavosToBRL(Math.round(totalFinalCentavos / n))}`,
                    value: n,
                  }))}
                onSelect={(val) => setParcelasFiado(Number(val))}
              />
            ) : null}

            {/* Bloco Recolhível de Mais Opções */}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setMostrarMaisOpcoesCheckout((v) => !v)}
              style={[
                styles.moreOptionsToggle,
                { backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.moreOptionsToggleText, { color: colors.text }]}>
                Mais opções ({isFiado ? 'desconto, taxa' : 'cliente, desconto, taxa'})
              </Text>
              <ChevronDown
                size={16}
                color={colors.textSecondary}
                style={{
                  transform: [
                    {
                      rotate:
                        mostrarMaisOpcoesCheckout || descontoCentavos > 0 || acrescimoCentavos > 0
                          ? '180deg'
                          : '0deg',
                    },
                  ],
                }}
              />
            </TouchableOpacity>

            {mostrarMaisOpcoesCheckout || descontoCentavos > 0 || acrescimoCentavos > 0 ? (
              <View
                style={[
                  styles.moreOptionsBox,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                {!isFiado ? (
                  <SelectInput
                    label="Cliente (opcional)"
                    leftIcon="clientes"
                    value={clienteSelecionadoId ?? 0}
                    searchable
                    options={[
                      { label: 'Sem identificar cliente (balcão)', value: 0 },
                      ...clientes.map((cli) => ({
                        label: cli.nome,
                        value: cli.id,
                        subtitle:
                          cli.limiteFiadoCentavos > 0
                            ? `Limite de fiado: ${formatCentavosToBRL(cli.limiteFiadoCentavos)}`
                            : undefined,
                      })),
                    ]}
                    onSelect={(val) => setClienteSelecionadoId(val === 0 ? null : Number(val))}
                  />
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <CurrencyInput
                      label="Desconto"
                      centavos={descontoCentavos}
                      onChangeCentavos={setDescontoCentavos}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <CurrencyInput
                      label="Taxa / Entrega"
                      centavos={acrescimoCentavos}
                      onChangeCentavos={setAcrescimoCentavos}
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        )}
      </AppModal>

      {/* Modal: Detalhes e Cancelamento da Venda */}
      <AppModal
        visible={modalDetalheVisivel}
        onClose={() => setModalDetalheVisivel(false)}
        title="Detalhes da Venda"
        subtitle={
          vendaDetalhe
            ? vendaDetalhe.codigoRegistro ?? `REG-${String(vendaDetalhe.id).padStart(6, '0')}`
            : undefined
        }
      >
        {vendaDetalhe ? (
          <View>
            <View
              style={[
                styles.detailStatusBox,
                {
                  backgroundColor:
                    vendaDetalhe.status === 'CONCLUIDO' ? colors.successSoft : colors.dangerSoft,
                  borderColor:
                    vendaDetalhe.status === 'CONCLUIDO'
                      ? colors.successBorder
                      : colors.dangerBorder,
                },
              ]}
            >
              <AppIcon
                name={vendaDetalhe.status === 'CONCLUIDO' ? 'confirmar' : 'estorno'}
                size={16}
                color={vendaDetalhe.status === 'CONCLUIDO' ? colors.success : colors.danger}
                accent={vendaDetalhe.status === 'CONCLUIDO' ? colors.success : colors.danger}
              />
              <Text
                style={[
                  styles.detailStatusText,
                  { color: vendaDetalhe.status === 'CONCLUIDO' ? colors.success : colors.danger },
                ]}
              >
                {vendaDetalhe.status === 'CONCLUIDO'
                  ? 'Operação Concluída'
                  : 'Operação Estornada / Cancelada'}
              </Text>
            </View>

            <View style={styles.detailMetaBox}>
              <Text style={[styles.detailMetaLine, { color: colors.textSecondary }]}>
                Data: {formatDateTimeBR(vendaDetalhe.createdAt)}
              </Text>
              {vendaDetalhe.observacoes ? (
                <Text style={[styles.detailMetaLine, { color: colors.textSecondary }]}>
                  Notas: {vendaDetalhe.observacoes}
                </Text>
              ) : null}
            </View>

            <Text style={[styles.detailSectionTitle, { color: colors.text }]}>Itens registrados</Text>
            <View>
              {vendaDetalhe.itens.map((item) => (
                <View
                  key={item.id}
                  style={[styles.detailItemRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.detailItemName, { color: colors.text }]}>
                      {item.descricaoSnapshot}
                    </Text>
                    <Text style={[styles.detailItemSub, TabularNums, { color: colors.textSecondary }]}>
                      {item.quantidade}x · {formatCentavosToBRL(item.precoUnitarioCentavos)}
                    </Text>
                  </View>
                  <Text style={[styles.detailItemTotal, TabularNums, { color: colors.text }]}>
                    {formatCentavosToBRL(item.subtotalCentavos)}
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: colors.backgroundElement, borderColor: colors.border, marginTop: 14 },
              ]}
            >
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: colors.textSecondary }]}>Subtotal</Text>
                <Text style={[styles.summaryItemValue, TabularNums, { color: colors.text }]}>
                  {formatCentavosToBRL(vendaDetalhe.subtotalCentavos)}
                </Text>
              </View>

              {vendaDetalhe.descontoCentavos > 0 ? (
                <View style={styles.summaryItemRow}>
                  <Text style={[styles.summaryItemLabel, { color: colors.success }]}>Desconto</Text>
                  <Text style={[styles.summaryItemValue, TabularNums, { color: colors.success }]}>
                    − {formatCentavosToBRL(vendaDetalhe.descontoCentavos)}
                  </Text>
                </View>
              ) : null}

              {vendaDetalhe.acrescimoCentavos > 0 ? (
                <View style={styles.summaryItemRow}>
                  <Text style={[styles.summaryItemLabel, { color: colors.warning }]}>Acréscimo</Text>
                  <Text style={[styles.summaryItemValue, TabularNums, { color: colors.warning }]}>
                    + {formatCentavosToBRL(vendaDetalhe.acrescimoCentavos)}
                  </Text>
                </View>
              ) : null}

              <View
                style={[
                  styles.summaryItemRow,
                  { marginTop: 6, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                ]}
              >
                <Text style={[styles.summaryTotalLabel, { color: colors.text }]}>Total Registrado</Text>
                <Text style={[styles.summaryTotalValue, TabularNums, { color: colors.primary }]}>
                  {formatCentavosToBRL(vendaDetalhe.valorTotalCentavos)}
                </Text>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <AppButton
                title="Baixar PDF"
                onPress={() => gerarPdfComprovante()}
                loading={gerandoPdfVenda}
                variant="primary"
                size="lg"
                icon={
                  <AppIcon
                    name="auditoria"
                    size={16}
                    color={colors.onPrimary}
                    accent={colors.onPrimary}
                  />
                }
              />

              <AppButton
                title="Compartilhar"
                onPress={() => compartilharComprovante()}
                variant="outline"
                size="md"
                icon={<Share2 size={15} color={colors.primary} strokeWidth={2.2} />}
              />

              {vendaDetalhe.status === 'CONCLUIDO' ? (
                <AppButton
                  title="Cancelar Venda"
                  onPress={confirmarEstornoVenda}
                  loading={estornandoVenda}
                  variant="danger"
                  size="md"
                  icon={<AppIcon name="estorno" size={16} color="#FFFFFF" accent="#FFFFFF" />}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </AppModal>

      <BarcodeScannerModal
        visible={scannerVisivel}
        onClose={() => {
          setScannerVisivel(false);
          setScannerFeedback(null);
        }}
        onScan={processarCodigoBarrasPdv}
        title="Leitor do PDV"
        subtitle="Aponte a câmera para adicionar ao carrinho"
        feedbackMessage={scannerFeedback}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  historySwitchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    gap: 6,
  },
  historySwitchText: {
    fontSize: 12,
    fontWeight: '700',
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
  catalogGrid: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  productCard: {
    width: '48.4%',
    borderRadius: Radius.lg,
    padding: 14,
    justifyContent: 'space-between',
  },
  cardFullPressable: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cardHeaderPressable: {
    minHeight: 72,
    marginBottom: 8,
  },
  productName: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    marginBottom: 6,
  },
  productPrice: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  productStock: {
    flex: 1,
    fontSize: 11.5,
  },
  addBtnCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardStepperFull: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 3,
    borderRadius: 10,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperQtyText: {
    fontSize: 13,
    fontWeight: '800',
    minWidth: 14,
    textAlign: 'center',
  },
  floatingCartWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  floatingCartBar: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  floatingCartLeft: {
    flex: 1,
    marginRight: 12,
  },
  floatingCartQty: {
    fontSize: 12,
    fontWeight: '600',
  },
  floatingCartTotal: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  floatingCheckoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radius.pill,
    gap: 6,
  },
  floatingCheckoutBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  checkoutHero: {
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 14,
  },
  checkoutHeroLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  checkoutHeroValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: 4,
  },
  checkoutFeeHint: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  cartHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cartHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  clearCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  clearCartText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cartItemsContainer: {
    marginBottom: 14,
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
    gap: 6,
    marginRight: 10,
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 18,
    textAlign: 'center',
  },
  cartRowTotal: {
    fontSize: 14,
    fontWeight: '700',
    marginRight: 4,
  },
  cartRowDelete: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  cedulasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  cedulaBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cedulaBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  moreOptionsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  moreOptionsToggleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  moreOptionsBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  checkoutFooterWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  checkoutFooterTotalCol: {
    minWidth: 96,
  },
  checkoutFooterLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  checkoutFooterTotal: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  successHeroBox: {
    alignItems: 'center',
    padding: 18,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 14,
  },
  successIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  successHeroTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  successHeroAmount: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  successHeroMeta: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 4,
  },
  trocoBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 14,
  },
  trocoLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  trocoValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  summaryBox: {
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 16,
  },
  summaryItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryItemLabel: {
    fontSize: 13,
  },
  summaryItemValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  summaryTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
  },
  summaryTotalValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  checkoutActions: {
    marginTop: 4,
  },
  historyContainer: {
    flex: 1,
  },
  historyList: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  historyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  historyCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyCode: {
    fontSize: 15,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyMetaText: {
    fontSize: 12,
    marginBottom: 10,
  },
  historyFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  historyPaymentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyPaymentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  historyTotal: {
    fontSize: 16,
    fontWeight: '800',
  },
  detailStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 8,
    marginBottom: 12,
  },
  detailStatusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  detailMetaBox: {
    marginBottom: 12,
    gap: 4,
  },
  detailMetaLine: {
    fontSize: 12,
  },
  detailSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detailItemName: {
    fontSize: 14,
    fontWeight: '600',
  },
  detailItemSub: {
    fontSize: 12,
    marginTop: 2,
  },
  detailItemTotal: {
    fontSize: 14,
    fontWeight: '700',
  },
});
