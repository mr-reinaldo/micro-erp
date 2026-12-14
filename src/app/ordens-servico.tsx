import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useDatabase } from '@/database';
import {
  OrdemServicoRepository,
  type OrdemServicoListItem,
  type OrdemServicoCompleta,
  type ItemOrdemServicoInput,
} from '@/repositories/ordem-servico.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { ServicoRepository } from '@/repositories/servico.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { StatusRegistroEnum } from '@/repositories/venda.repository';
import type { Cliente, Servico, Produto, MeioPagamento } from '@/database/types';
import { formatCentavosToBRL, formatBpsToPercentual } from '@/utils/currency';
import { formatDateTimeBR } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums, type ThemeColors } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchToolbar } from '@/components/ui/search-toolbar';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { SelectInput } from '@/components/ui/select-input';
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { FadeSlideIn } from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { FileExportService } from '@/services/file-export.service';
import { NotificationService } from '@/services/notification.service';

function getStatusMeta(status: StatusRegistroEnum, colors: ThemeColors) {
  switch (status) {
    case 'ORCAMENTO':
      return { label: 'Orçamento', bg: colors.warningSoft, color: colors.warning };
    case 'EM_ANDAMENTO':
      return { label: 'Em andamento', bg: colors.primarySoft, color: colors.primary };
    case 'CONCLUIDO':
      return { label: 'Concluída', bg: colors.successSoft, color: colors.success };
    case 'CANCELADO':
      return { label: 'Cancelada', bg: colors.dangerSoft, color: colors.danger };
  }
}

export default function OrdensServicoScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [ordens, setOrdens] = useState<OrdemServicoListItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);

  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal: Nova ou Edição de O.S. / Orçamento
  const [modalNovaOsAberto, setModalNovaOsAberto] = useState(false);
  const [osEditandoId, setOsEditandoId] = useState<number | null>(null);
  const [clienteId, setClienteId] = useState<number | null>(null);
  const [statusInicial, setStatusInicial] = useState<'ORCAMENTO' | 'EM_ANDAMENTO'>('ORCAMENTO');
  const [observacoes, setObservacoes] = useState('');
  const [descontoOsCentavos, setDescontoOsCentavos] = useState(0);
  const [acrescimoOsCentavos, setAcrescimoOsCentavos] = useState(0);
  const [meioPagamentoId, setMeioPagamentoId] = useState<number | null>(null);
  const [itensOs, setItensOs] = useState<ItemOrdemServicoInput[]>([]);
  const [salvando, setSalvando] = useState(false);

  const [tipoNovoItem, setTipoNovoItem] = useState<'SERVICO' | 'PRODUTO'>('SERVICO');
  const [servicoSelecionadoId, setServicoSelecionadoId] = useState<number | null>(null);
  const [produtoSelecionadoId, setProdutoSelecionadoId] = useState<number | null>(null);
  const [qtdNovoItem, setQtdNovoItem] = useState('1');
  const [valorUnitarioNovoItem, setValorUnitarioNovoItem] = useState(0);

  // Modal Único de Detalhes + Conclusão (ZERO Modais Aninhados — Regra 3 AGENTS.md!)
  const [osDetalhe, setOsDetalhe] = useState<OrdemServicoCompleta | null>(null);
  const [modalDetalheAberto, setModalDetalheAberto] = useState(false);
  const [etapaModalDetalhe, setEtapaModalDetalhe] = useState<'RESUMO' | 'CONCLUIR' | 'CONCLUIDA'>('RESUMO');
  const [meioConclusaoId, setMeioConclusaoId] = useState<number | null>(null);
  const [clienteConclusaoId, setClienteConclusaoId] = useState<number | null>(null);
  const [parcelasConclusao, setParcelasConclusao] = useState(1);
  const [gerandoPdfOs, setGerandoPdfOs] = useState(false);
  const [concluindo, setConcluindo] = useState(false);

  const PAGE_SIZE = 60;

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
      const cliRepo = new ClienteRepository(db);
      const srvRepo = new ServicoRepository(db);
      const prodRepo = new ProdutoRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [listaCli, listaSrv, listaProd, listaMeios] = await Promise.all([
        cliRepo.listar({ limit: 350 }),
        srvRepo.listar({ limit: 250 }),
        prodRepo.listar({ limit: 250 }),
        meioRepo.listar(true),
      ]);

      setClientes(listaCli);
      setServicos(listaSrv);
      setProdutos(listaProd);
      setMeiosPagamento(listaMeios);

      if (listaMeios.length > 0) {
        setMeioPagamentoId((prev) => {
          if (prev !== null) return prev;
          const preferencial =
            listaMeios.find((m) => m.tipo === 'PIX') ??
            listaMeios.find((m) => m.tipo === 'DINHEIRO') ??
            listaMeios[0];
          return preferencial.id;
        });
      }
    } catch (err) {
      console.error('[OrdensServico] Erro ao carregar auxiliares:', err);
    }
  }, [db]);

  const carregarOrdens = useCallback(async () => {
    try {
      const osRepo = new OrdemServicoRepository(db);
      const listaOs = await osRepo.listar({
        status: statusFiltro ? (statusFiltro as StatusRegistroEnum) : undefined,
        busca: buscaDebounced.trim() || undefined,
        limit: PAGE_SIZE,
        offset: 0,
      });

      setOrdens(listaOs);
      setHasMore(listaOs.length === PAGE_SIZE);
    } catch (err) {
      console.error('[OrdensServico] Erro ao carregar O.S.:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, statusFiltro, buscaDebounced]);

  useFocusEffect(
    useCallback(() => {
      carregarAuxiliares();
      carregarOrdens();
    }, [carregarAuxiliares, carregarOrdens]),
  );

  const carregarMaisOrdens = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const osRepo = new OrdemServicoRepository(db);
      const mais = await osRepo.listar({
        status: statusFiltro ? (statusFiltro as StatusRegistroEnum) : undefined,
        busca: buscaDebounced.trim() || undefined,
        limit: PAGE_SIZE,
        offset: ordens.length,
      });
      setOrdens((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarOrdens();
  };

  const abrirModalNovaOs = () => {
    setOsEditandoId(null);
    setClienteId(null);
    setStatusInicial('ORCAMENTO');
    setObservacoes('');
    setDescontoOsCentavos(0);
    setAcrescimoOsCentavos(0);
    setItensOs([]);
    setTipoNovoItem('SERVICO');
    setServicoSelecionadoId(null);
    setProdutoSelecionadoId(null);
    setQtdNovoItem('1');
    setValorUnitarioNovoItem(0);
    setModalNovaOsAberto(true);
  };

  const abrirEdicaoOsAberta = (os: OrdemServicoCompleta) => {
    // Fecha o modal de detalhe antes de abrir o editor — Zero Modais Aninhados!
    setModalDetalheAberto(false);
    setOsEditandoId(os.id);
    setClienteId(os.clienteId);
    setStatusInicial(os.status === 'EM_ANDAMENTO' ? 'EM_ANDAMENTO' : 'ORCAMENTO');
    setObservacoes(os.observacoes ?? '');
    setDescontoOsCentavos(os.descontoCentavos ?? 0);
    setAcrescimoOsCentavos(os.acrescimoCentavos ?? 0);
    setMeioPagamentoId(os.meioPagamentoId);
    setItensOs(
      os.itens.map((it) => ({
        tipoItem: it.tipoItem as 'PRODUTO' | 'SERVICO',
        produtoId: it.produtoId ?? undefined,
        servicoId: it.servicoId ?? undefined,
        quantidade: it.quantidade,
        precoUnitarioCentavos: it.precoUnitarioCentavos,
        custoUnitarioCentavos: it.custoUnitarioCentavos,
        descontoItemCentavos: it.descontoItemCentavos,
        descricaoSnapshot: it.descricaoSnapshot,
      })),
    );
    setModalNovaOsAberto(true);
  };

  const handleSelectServico = (idVal: string | number) => {
    const idNum = Number(idVal);
    setServicoSelecionadoId(idNum);
    const srv = servicos.find((s) => s.id === idNum);
    if (srv) {
      setValorUnitarioNovoItem(srv.valorPadraoCentavos);
    }
  };

  const handleSelectProduto = (idVal: string | number) => {
    const idNum = Number(idVal);
    setProdutoSelecionadoId(idNum);
    const prod = produtos.find((p) => p.id === idNum);
    if (prod) {
      setValorUnitarioNovoItem(prod.precoVendaCentavos);
    }
  };

  const adicionarItemNaOs = () => {
    const qtd = parseFloat(qtdNovoItem.replace(',', '.'));
    if (isNaN(qtd) || qtd <= 0) {
      Alert.alert('Validação', 'Informe uma quantidade válida e positiva.');
      return;
    }
    if (valorUnitarioNovoItem <= 0) {
      Alert.alert('Validação', 'O valor unitário deve ser maior que zero.');
      return;
    }

    if (tipoNovoItem === 'SERVICO') {
      if (!servicoSelecionadoId) {
        Alert.alert('Validação', 'Selecione um serviço.');
        return;
      }
      const srv = servicos.find((s) => s.id === servicoSelecionadoId);
      if (!srv) return;

      setItensOs((prev) => [
        ...prev,
        {
          tipoItem: 'SERVICO',
          servicoId: srv.id,
          descricaoSnapshot: srv.nome,
          quantidade: qtd,
          precoUnitarioCentavos: valorUnitarioNovoItem,
          custoUnitarioCentavos: srv.custoEstimadoCentavos,
        },
      ]);
      setServicoSelecionadoId(null);
      setValorUnitarioNovoItem(0);
      setQtdNovoItem('1');
    } else {
      if (!produtoSelecionadoId) {
        Alert.alert('Validação', 'Selecione uma peça/produto do estoque.');
        return;
      }
      const prod = produtos.find((p) => p.id === produtoSelecionadoId);
      if (!prod) return;

      setItensOs((prev) => [
        ...prev,
        {
          tipoItem: 'PRODUTO',
          produtoId: prod.id,
          descricaoSnapshot: prod.nome,
          quantidade: qtd,
          precoUnitarioCentavos: valorUnitarioNovoItem,
          custoUnitarioCentavos: prod.precoCustoCentavos,
        },
      ]);
      setProdutoSelecionadoId(null);
      setValorUnitarioNovoItem(0);
      setQtdNovoItem('1');
    }
  };

  const removerItemDaOs = (index: number) => {
    setItensOs((prev) => prev.filter((_, idx) => idx !== index));
  };

  const subtotalCalculadoCentavos = itensOs.reduce(
    (acc, it) => acc + Math.round(it.quantidade * it.precoUnitarioCentavos),
    0,
  );
  const totalCalculadoCentavos = Math.max(
    0,
    subtotalCalculadoCentavos - descontoOsCentavos + acrescimoOsCentavos,
  );

  const executarSalvarOs = async () => {
    if (!meioPagamentoId) return;
    try {
      setSalvando(true);
      const osRepo = new OrdemServicoRepository(db);

      if (osEditandoId) {
        await osRepo.atualizarAberta(osEditandoId, {
          clienteId: clienteId ?? null,
          meioPagamentoId,
          descontoCentavos: descontoOsCentavos,
          acrescimoCentavos: acrescimoOsCentavos,
          observacoes: observacoes.trim() || null,
          itens: itensOs,
        });
      } else {
        await osRepo.criar({
          clienteId: clienteId ?? undefined,
          status: statusInicial,
          descontoCentavos: descontoOsCentavos,
          acrescimoCentavos: acrescimoOsCentavos,
          observacoes: observacoes.trim() || undefined,
          meioPagamentoId,
          itens: itensOs,
        });
      }

      const idsPecasOs = itensOs
        .filter((i) => i.tipoItem === 'PRODUTO' && typeof i.produtoId === 'number')
        .map((i) => i.produtoId as number);

      setModalNovaOsAberto(false);
      setOsEditandoId(null);
      carregarOrdens();
      NotificationService.avaliarEventosPosOperacao(db, idsPecasOs).catch(() => {});
    } catch (err: any) {
      Alert.alert('Erro ao salvar O.S.', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvarNovaOs = async () => {
    if (itensOs.length === 0) {
      Alert.alert('Atenção', 'Adicione pelo menos um serviço ou peça na O.S.');
      return;
    }
    if (!meioPagamentoId) {
      Alert.alert('Atenção', 'Selecione uma classificação / forma prevista.');
      return;
    }

    const temItemPendente =
      (tipoNovoItem === 'SERVICO' && servicoSelecionadoId !== null) ||
      (tipoNovoItem === 'PRODUTO' && produtoSelecionadoId !== null);

    if (temItemPendente) {
      Alert.alert(
        'Item não incluído',
        'Você selecionou um item mas ainda não tocou em "Incluir Item na O.S.". Deseja salvar mesmo assim?',
        [
          { text: 'Voltar e Incluir', style: 'cancel' },
          { text: 'Salvar Assim Mesmo', onPress: executarSalvarOs },
        ],
      );
      return;
    }

    await executarSalvarOs();
  };

  const abrirDetalheOs = async (id: number) => {
    try {
      const osRepo = new OrdemServicoRepository(db);
      const comp = await osRepo.buscarPorId(id);
      if (comp) {
        setOsDetalhe(comp);
        setEtapaModalDetalhe('RESUMO');
        setMeioConclusaoId(comp.meioPagamentoId);
        setClienteConclusaoId(comp.clienteId);
        setModalDetalheAberto(true);
      }
    } catch (err: any) {
      Alert.alert('Erro ao carregar O.S.', err.message ?? String(err));
    }
  };

  const transitarStatus = async (novoStatus: StatusRegistroEnum) => {
    if (!osDetalhe) return;

    if (novoStatus === 'CONCLUIDO') {
      // Transição inline dentro do mesmo AppModal — ZERO modais aninhados!
      setMeioConclusaoId(osDetalhe.meioPagamentoId);
      setClienteConclusaoId(osDetalhe.clienteId);
      setParcelasConclusao(osDetalhe.parcelas || 1);
      setEtapaModalDetalhe('CONCLUIR');
      return;
    }

    if (novoStatus === 'CANCELADO') {
      Alert.alert(
        'Cancelar O.S.',
        'Deseja realmente cancelar esta Ordem de Serviço? Peças já baixadas serão devolvidas ao estoque e os lançamentos financeiros revertidos.',
        [
          { text: 'Voltar', style: 'cancel' },
          {
            text: 'Sim, Cancelar',
            style: 'destructive',
            onPress: async () => {
              try {
                const osRepo = new OrdemServicoRepository(db);
                await osRepo.atualizarStatus(osDetalhe.id, 'CANCELADO');
                setModalDetalheAberto(false);
                setEtapaModalDetalhe('RESUMO');
                setOsDetalhe(null);
                carregarOrdens();
              } catch (err: any) {
                Alert.alert('Erro ao cancelar', err.message ?? String(err));
              }
            },
          },
        ],
      );
      return;
    }

    try {
      const osRepo = new OrdemServicoRepository(db);
      await osRepo.atualizarStatus(osDetalhe.id, novoStatus);
      setModalDetalheAberto(false);
      setEtapaModalDetalhe('RESUMO');
      setOsDetalhe(null);
      carregarOrdens();
    } catch (err: any) {
      Alert.alert('Erro ao atualizar status', err.message ?? String(err));
    }
  };

  const confirmarExclusaoOs = () => {
    if (!osDetalhe) return;
    Alert.alert(
      'Excluir Registro',
      'Deseja remover definitivamente este orçamento/registro cancelado?',
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              const osRepo = new OrdemServicoRepository(db);
              await osRepo.excluir(osDetalhe.id);
              setModalDetalheAberto(false);
              setEtapaModalDetalhe('RESUMO');
              setOsDetalhe(null);
              carregarOrdens();
            } catch (err: any) {
              Alert.alert('Erro ao excluir', err.message ?? String(err));
            }
          },
        },
      ],
    );
  };

  const meioConclusaoAtual = meiosPagamento.find((m) => m.id === meioConclusaoId);
  const permiteParcelarConclusao = Boolean(
    meioConclusaoAtual?.permiteParcelamento || meioConclusaoAtual?.tipo === 'FIADO',
  );

  const efetivarConclusaoOs = async () => {
    if (!osDetalhe || !meioConclusaoId) return;
    const clienteAplicado = osDetalhe.clienteId ?? clienteConclusaoId ?? null;
    try {
      setConcluindo(true);
      const osRepo = new OrdemServicoRepository(db);
      await osRepo.atualizarStatus(osDetalhe.id, 'CONCLUIDO', {
        meioPagamentoId: meioConclusaoId,
        parcelas: permiteParcelarConclusao ? parcelasConclusao : 1,
        clienteId: clienteAplicado,
      });

      const cliEncontrado = clienteAplicado
        ? clientes.find((c) => c.id === clienteAplicado)
        : undefined;
      setOsDetalhe({
        ...osDetalhe,
        status: 'CONCLUIDO',
        clienteId: clienteAplicado,
        clienteNome: cliEncontrado?.nome ?? osDetalhe.clienteNome ?? 'Consumidor Balcão',
        meioPagamentoId: meioConclusaoId,
        meioPagamentoNome: meioConclusaoAtual?.nome ?? osDetalhe.meioPagamentoNome,
        parcelas: permiteParcelarConclusao ? parcelasConclusao : 1,
      });
      const idsPecasConcluidas = osDetalhe.itens
        .filter((i) => i.tipoItem === 'PRODUTO' && typeof i.produtoId === 'number')
        .map((i) => i.produtoId as number);

      setEtapaModalDetalhe('CONCLUIDA');
      carregarOrdens();
      NotificationService.avaliarEventosPosOperacao(db, idsPecasConcluidas).catch(() => {});
    } catch (err: any) {
      Alert.alert('Erro ao concluir O.S.', err.message ?? String(err));
    } finally {
      setConcluindo(false);
    }
  };

  const confirmarConclusao = async () => {
    if (!osDetalhe) return;
    if (!meioConclusaoId) {
      Alert.alert('Atenção', 'Escolha como o cliente pagou para finalizar o serviço.');
      return;
    }

    const clienteAplicado = osDetalhe.clienteId ?? clienteConclusaoId ?? null;

    if (meioConclusaoAtual?.tipo === 'FIADO') {
      if (!clienteAplicado) {
        Alert.alert(
          'Fiado Exige Cliente',
          'Selecione um cliente cadastrado acima antes de registrar no Fiado.',
        );
        return;
      }

      const cli = clientes.find((c) => c.id === clienteAplicado);
      if (cli && cli.limiteFiadoCentavos > 0) {
        const cliRepo = new ClienteRepository(db);
        const saldoAtual = await cliRepo.obterSaldoDevedor(clienteAplicado);
        const projetado = saldoAtual + osDetalhe.valorTotalCentavos;
        if (projetado > cli.limiteFiadoCentavos) {
          Alert.alert(
            'Limite de Fiado Excedido',
            `O cliente "${cli.nome}" possui limite de ${formatCentavosToBRL(cli.limiteFiadoCentavos)}.\n\n` +
              `• Saldo em aberto: ${formatCentavosToBRL(saldoAtual)}\n` +
              `• Esta O.S.: ${formatCentavosToBRL(osDetalhe.valorTotalCentavos)}\n` +
              `• Total projetado: ${formatCentavosToBRL(projetado)}\n\nDeseja registrar mesmo assim?`,
            [
              { text: 'Revisar', style: 'cancel' },
              {
                text: 'Registrar Mesmo Assim',
                style: 'destructive',
                onPress: efetivarConclusaoOs,
              },
            ],
          );
          return;
        }
      }
    }

    await efetivarConclusaoOs();
  };

  const gerarPdfOs = async (os: OrdemServicoCompleta) => {
    try {
      setGerandoPdfOs(true);
      const estab = await AppSettingsService.getAuthUser();
      const codigo = os.codigoRegistro ?? `REG-${String(os.id).padStart(6, '0')}`;
      const meta = getStatusMeta(os.status, colors);
      const tituloDoc =
        os.status === 'ORCAMENTO' ? 'Orçamento de Serviço' : 'Ordem de Serviço';

      const html = FileExportService.gerarHtmlDemonstrativoRegistro({
        estabelecimento: estab,
        tituloDocumento: tituloDoc,
        codigo,
        statusLabel: meta.label,
        dataHora: formatDateTimeBR(os.createdAt),
        clienteNome: os.clienteNome ?? 'Consumidor Balcão',
        formaRegistro: os.meioPagamentoNome,
        observacoes: os.observacoes,
        itens: os.itens.map((it) => ({
          descricao: it.descricaoSnapshot,
          quantidade: it.quantidade,
          precoUnitarioCentavos: it.precoUnitarioCentavos,
          descontoItemCentavos: it.descontoItemCentavos,
          subtotalCentavos: it.subtotalCentavos,
        })),
        subtotalCentavos: os.subtotalCentavos,
        descontoCentavos: os.descontoCentavos,
        acrescimoCentavos: os.acrescimoCentavos,
        valorTotalCentavos: os.valorTotalCentavos,
      });

      await FileExportService.gerarECompartilharPdf({
        nomeArquivo: `OS_${codigo}.pdf`,
        html,
        tituloDialogo: `${tituloDoc} ${codigo}`,
      });
    } catch (err: any) {
      Alert.alert('Demonstrativo PDF', err.message ?? String(err));
    } finally {
      setGerandoPdfOs(false);
    }
  };

  const compartilharOs = async (os: OrdemServicoCompleta) => {
    try {
      const codigo = os.codigoRegistro ?? `REG-${String(os.id).padStart(6, '0')}`;
      const meta = getStatusMeta(os.status, colors);
      const itensTxt = os.itens
        .map(
          (i) =>
            `• ${i.quantidade}x ${i.descricaoSnapshot}: ${formatCentavosToBRL(i.subtotalCentavos)}`,
        )
        .join('\n');

      const texto = [
        `*ORDEM DE SERVIÇO ${codigo}*`,
        `Cliente: ${os.clienteNome ?? 'Consumidor Balcão'}`,
        `Status: ${meta.label}`,
        os.observacoes ? `Equipamento / Diagnóstico: ${os.observacoes}` : '',
        `---------------------------------`,
        itensTxt,
        `---------------------------------`,
        `*TOTAL: ${formatCentavosToBRL(os.valorTotalCentavos)}*`,
      ]
        .filter(Boolean)
        .join('\n');

      await Share.share({ message: texto, title: `O.S. ${codigo}` });
    } catch (err: any) {
      Alert.alert('Erro ao compartilhar', err.message ?? String(err));
    }
  };

  return (
    <View style={[styles.rootContainer, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Ordens de Serviço"
        onBack={() => router.back()}
        actionLabel="Nova"
        onAction={abrirModalNovaOs}
        noBorder
      />

      <View style={styles.toolbarWrap}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por código, cliente ou equipamento..."
        />

        <SelectInput
          compact
          leftIcon="filtrar"
          value={statusFiltro}
          options={[
            { label: 'Todos os Status', value: '' },
            { label: 'Orçamentos Abertos', value: 'ORCAMENTO' },
            { label: 'Em Andamento', value: 'EM_ANDAMENTO' },
            { label: 'Concluídas', value: 'CONCLUIDO' },
            { label: 'Canceladas', value: 'CANCELADO' },
          ]}
          onSelect={(val) => setStatusFiltro(String(val))}
        />
      </View>

      {loading ? (
        <LoadingState message="Carregando ordens de serviço..." />
      ) : ordens.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="ordem-servico" size={32} color={colors.primary} accent={colors.accent} />}
          title={busca.trim() || statusFiltro ? 'Nenhuma O.S. encontrada' : 'Nenhuma O.S. ou orçamento'}
          description="Toque em '+ Nova O.S.' no cabeçalho para registrar manutenções, diagnósticos, peças e mão de obra."
        />
      ) : (
        <FlatList
          data={ordens}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMaisOrdens}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const meta = getStatusMeta(item.status, colors);

            return (
              <TouchableOpacity
                style={[
                  styles.osCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
                activeOpacity={0.76}
                onPress={() => abrirDetalheOs(item.id)}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>
                      {item.clienteNome || 'Cliente de balcão'}
                    </Text>
                  </View>

                  <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: meta.color }]} numberOfLines={1}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                {item.observacoes ? (
                  <Text style={[styles.obsPreview, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.observacoes}
                  </Text>
                ) : null}

                <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                  <Text style={[styles.metaDate, { color: colors.textSecondary }]} numberOfLines={1}>
                    {formatDateTimeBR(item.createdAt)}
                  </Text>
                  <Text style={[styles.totalVal, TabularNums, { color: colors.text }]} numberOfLines={1}>
                    {formatCentavosToBRL(item.valorTotalCentavos)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Modal: Nova ou Edição de O.S. / Orçamento */}
      <AppModal
        visible={modalNovaOsAberto}
        onClose={() => {
          setModalNovaOsAberto(false);
          setOsEditandoId(null);
        }}
        title={osEditandoId ? 'Editar Ordem de Serviço' : 'Nova Ordem de Serviço'}
        subtitle={
          osEditandoId
            ? 'Revisão de peças, mão de obra e valores'
            : 'Orçamento ou serviço em andamento'
        }
        closeOnBackdrop={false}
      >
        <SelectInput
          label="Cliente"
          leftIcon="clientes"
          searchable
          value={clienteId ?? 0}
          options={[
            { label: 'Consumidor Balcão', value: 0 },
            ...clientes.map((c) => ({
              label: c.nome,
              value: c.id,
              subtitle: c.telefone ? `Tel: ${c.telefone}` : undefined,
            })),
          ]}
          onSelect={(val) => setClienteId(val === 0 ? null : Number(val))}
        />

        {!osEditandoId ? (
          <SelectInput
            label="Situação Atual"
            leftIcon="ordem-servico"
            value={statusInicial}
            options={[
              {
                label: 'Só Orçamento (não mexe no estoque)',
                value: 'ORCAMENTO',
                subtitle: 'Esperando o cliente aprovar',
              },
              {
                label: 'Já Começou (separa peças do estoque)',
                value: 'EM_ANDAMENTO',
                subtitle: 'Cliente já autorizou o serviço',
              },
            ]}
            onSelect={(val) => setStatusInicial(val as 'ORCAMENTO' | 'EM_ANDAMENTO')}
          />
        ) : null}

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          O que precisa ser feito?
        </Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Celular não carrega · Troca de conector"
          placeholderTextColor={colors.textMuted}
          value={observacoes}
          onChangeText={setObservacoes}
        />

        {/* Construtor de Itens da O.S. */}
        <View
          style={[
            styles.addItemCard,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <SelectInput
            label="Adicionar Item na O.S."
            compact
            leftIcon={tipoNovoItem === 'SERVICO' ? 'servicos' : 'produtos'}
            value={tipoNovoItem}
            options={[
              { label: 'Mão de Obra / Serviço', value: 'SERVICO' },
              { label: 'Peça / Produto do Estoque', value: 'PRODUTO' },
            ]}
            onSelect={(val) => {
              setTipoNovoItem(val as 'SERVICO' | 'PRODUTO');
              setServicoSelecionadoId(null);
              setProdutoSelecionadoId(null);
              setValorUnitarioNovoItem(0);
            }}
            containerStyle={{ marginBottom: 10 }}
          />

          {tipoNovoItem === 'SERVICO' ? (
            <SelectInput
              placeholder="Escolha o serviço cadastrado..."
              value={servicoSelecionadoId ?? ''}
              options={servicos.map((s) => ({
                label: s.nome,
                value: s.id,
                subtitle: formatCentavosToBRL(s.valorPadraoCentavos),
              }))}
              onSelect={handleSelectServico}
            />
          ) : (
            <SelectInput
              placeholder="Escolha a peça do estoque..."
              value={produtoSelecionadoId ?? ''}
              options={produtos.map((p) => ({
                label: p.nome,
                value: p.id,
                subtitle: `${formatCentavosToBRL(p.precoVendaCentavos)} · Est: ${p.estoqueAtual}`,
              }))}
              onSelect={handleSelectProduto}
            />
          )}

          <View style={styles.twoCols}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Qtd</Text>
              <TextInput
                style={[
                  styles.input,
                  TabularNums,
                  { color: colors.text, backgroundColor: colors.card, borderColor: colors.border },
                ]}
                value={qtdNovoItem}
                onChangeText={setQtdNovoItem}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 2 }}>
              <CurrencyInput
                label="Valor Unitário"
                centavos={valorUnitarioNovoItem}
                onChangeCentavos={setValorUnitarioNovoItem}
              />
            </View>
          </View>

          <AppButton
            title="Incluir Item na O.S."
            onPress={adicionarItemNaOs}
            variant="outline"
            size="sm"
            style={{ backgroundColor: colors.card }}
            icon={
              <AppIcon
                name="adicionar"
                size={15}
                color={colors.primary}
                accent={colors.primary}
                strokeWidth={2.4}
              />
            }
          />
        </View>

        {itensOs.length > 0 ? (
          <View style={styles.addedList}>
            {itensOs.map((it, idx) => (
              <View
                key={`${it.descricaoSnapshot}-${idx}`}
                style={[styles.addedRow, { borderBottomColor: colors.border }]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.addedName, { color: colors.text }]} numberOfLines={1}>
                    {it.descricaoSnapshot}
                  </Text>
                  <Text style={[styles.addedMeta, TabularNums, { color: colors.textSecondary }]}>
                    {it.quantidade}x · {formatCentavosToBRL(it.precoUnitarioCentavos)}
                  </Text>
                </View>
                <Text style={[styles.addedSubtotal, TabularNums, { color: colors.text }]}>
                  {formatCentavosToBRL(Math.round(it.quantidade * it.precoUnitarioCentavos))}
                </Text>
                <TouchableOpacity
                  onPress={() => removerItemDaOs(idx)}
                  style={styles.removeAddedBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <AppIcon name="fechar" size={14} color={colors.danger} accent={colors.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.twoCols}>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Desconto"
              centavos={descontoOsCentavos}
              onChangeCentavos={setDescontoOsCentavos}
            />
          </View>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Acréscimo / Taxa"
              centavos={acrescimoOsCentavos}
              onChangeCentavos={setAcrescimoOsCentavos}
            />
          </View>
        </View>

        <SelectInput
          label="Como o cliente pretende pagar?"
          leftIcon="meios-pagamento"
          value={meioPagamentoId}
          options={meiosPagamento.map((m) => ({
            label: m.nome,
            value: m.id,
          }))}
          onSelect={(val) => setMeioPagamentoId(Number(val))}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary }}>Total</Text>
          <Text style={[TabularNums, { fontSize: 18, fontWeight: '800', color: colors.primary }]}>
            {formatCentavosToBRL(totalCalculadoCentavos)}
          </Text>
        </View>

        <AppButton
          title={osEditandoId ? 'Salvar Alterações' : 'Salvar O.S.'}
          onPress={salvarNovaOs}
          loading={salvando}
          variant="primary"
          size="lg"
        />
      </AppModal>

      {/* Modal Único: Detalhes e Conclusão da O.S. (Fiel ao mockup 8 · Ordem de serviço + Zero Modais Aninhados) */}
      {osDetalhe ? (
        <AppModal
          visible={modalDetalheAberto}
          onClose={() => {
            setModalDetalheAberto(false);
            setEtapaModalDetalhe('RESUMO');
          }}
          title={
            etapaModalDetalhe === 'CONCLUIR'
              ? 'Receber e Concluir O.S.'
              : etapaModalDetalhe === 'CONCLUIDA'
              ? 'O.S. Concluída'
              : osDetalhe.codigoRegistro ?? `REG-${String(osDetalhe.id).padStart(6, '0')}`
          }
          subtitle={osDetalhe.clienteNome ?? 'Consumidor Balcão'}
          closeOnBackdrop={etapaModalDetalhe !== 'CONCLUIR'}
        >
          <FadeSlideIn
            triggerKey={etapaModalDetalhe}
            direction={etapaModalDetalhe === 'CONCLUIR' ? 'left' : 'right'}
            distance={14}
            duration={190}
          >
          {etapaModalDetalhe === 'RESUMO' ? (
            <View>
              {/* Cabeçalho e compartilhamento */}
              <View style={styles.detalheTopBar}>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: getStatusMeta(osDetalhe.status, colors).bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: getStatusMeta(osDetalhe.status, colors).color },
                    ]}
                  >
                    {getStatusMeta(osDetalhe.status, colors).label}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.sharePill, { backgroundColor: colors.primary }]}
                    activeOpacity={0.75}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    disabled={gerandoPdfOs}
                    onPress={() => gerarPdfOs(osDetalhe)}
                  >
                    <AppIcon
                      name="auditoria"
                      size={14}
                      color={colors.onPrimary}
                      accent={colors.onPrimary}
                    />
                    <Text style={[styles.sharePillText, { color: colors.onPrimary }]}>
                      {gerandoPdfOs ? 'Gerando...' : 'PDF'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.sharePill, { backgroundColor: colors.primarySoft }]}
                    activeOpacity={0.75}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => compartilharOs(osDetalhe)}
                  >
                    <Share2 size={14} color={colors.primary} />
                    <Text style={[styles.sharePillText, { color: colors.primary }]}>Texto</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {osDetalhe.observacoes ? (
                <Text style={[styles.detalheObsText, { color: colors.textSecondary }]}>
                  {osDetalhe.observacoes}
                </Text>
              ) : null}

              {/* Stepper Vertical de Etapas com conector contínuo */}
              {osDetalhe.status !== 'CANCELADO' ? (
                <View
                  style={[
                    styles.timelineCard,
                    { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                  ]}
                >
                  {(
                    [
                      { key: 'ORCAMENTO', label: 'Orçamento anotado' },
                      { key: 'EM_ANDAMENTO', label: 'Em andamento · peças separadas' },
                      { key: 'CONCLUIDO', label: 'Pronto e entregue' },
                    ] as const
                  ).map((step, idx, arr) => {
                    const order = ['ORCAMENTO', 'EM_ANDAMENTO', 'CONCLUIDO'];
                    const currentIdx = order.indexOf(osDetalhe.status);
                    const done = idx < currentIdx || osDetalhe.status === 'CONCLUIDO';
                    const active = idx === currentIdx && osDetalhe.status !== 'CONCLUIDO';
                    const isLast = idx === arr.length - 1;

                    return (
                      <View
                        key={step.key}
                        style={[
                          styles.timelineRow,
                          !isLast && { paddingBottom: 14 },
                        ]}
                      >
                        <View style={styles.timelineTrackCol}>
                          <View
                            style={[
                              styles.timelineDot,
                              {
                                backgroundColor: done
                                  ? colors.success
                                  : active
                                  ? colors.accent
                                  : colors.card,
                                borderColor: done
                                  ? colors.success
                                  : active
                                  ? colors.accent
                                  : colors.borderStrong,
                              },
                            ]}
                          />
                          {!isLast ? (
                            <View
                              style={[
                                styles.timelineLine,
                                {
                                  backgroundColor: done ? colors.success : colors.borderStrong,
                                },
                              ]}
                            />
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.timelineLabel,
                            {
                              color: active || done ? colors.text : colors.textMuted,
                              fontWeight: active ? '800' : done ? '600' : '500',
                            },
                          ]}
                        >
                          {step.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {/* Lista de Peças e Serviços */}
              <View
                style={[
                  styles.itemsGroupCard,
                  { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                ]}
              >
                {osDetalhe.itens.map((it) => (
                  <View
                    key={it.id}
                    style={[styles.detalheItemRow, { borderBottomColor: colors.border }]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.detalheItemName, { color: colors.text }]}>
                        {it.descricaoSnapshot}
                      </Text>
                      <Text style={[styles.detalheItemSub, TabularNums, { color: colors.textSecondary }]}>
                        {it.tipoItem === 'SERVICO' ? 'Serviço' : 'Peça'} · {it.quantidade}x{' '}
                        {formatCentavosToBRL(it.precoUnitarioCentavos)}
                      </Text>
                    </View>
                    <Text style={[styles.detalheItemVal, TabularNums, { color: colors.text }]}>
                      {formatCentavosToBRL(it.subtotalCentavos)}
                    </Text>
                  </View>
                ))}

                <View style={styles.detalheTotalRow}>
                  <Text style={[styles.detalheTotalLabel, { color: colors.textSecondary }]}>
                    Total da O.S.
                  </Text>
                  <Text style={[styles.detalheTotalVal, TabularNums, { color: colors.primary }]}>
                    {formatCentavosToBRL(osDetalhe.valorTotalCentavos)}
                  </Text>
                </View>
              </View>

              {/* Ações de Transição (Concluir no topo, depois Iniciar, Editar, Cancelar/Excluir em danger) */}
              <View style={styles.actionsStack}>
                {osDetalhe.status === 'ORCAMENTO' || osDetalhe.status === 'EM_ANDAMENTO' ? (
                  <AppButton
                    title="Concluir Serviço"
                    onPress={() => transitarStatus('CONCLUIDO')}
                    variant="primary"
                    size="lg"
                  />
                ) : null}

                {osDetalhe.status === 'ORCAMENTO' ? (
                  <AppButton
                    title="Iniciar Serviço"
                    onPress={() => transitarStatus('EM_ANDAMENTO')}
                    variant="secondary"
                    size="md"
                  />
                ) : null}

                {osDetalhe.status === 'ORCAMENTO' || osDetalhe.status === 'EM_ANDAMENTO' ? (
                  <AppButton
                    title="Editar Itens"
                    onPress={() => abrirEdicaoOsAberta(osDetalhe)}
                    variant="outline"
                    size="md"
                    icon={
                      <AppIcon
                        name="editar"
                        size={15}
                        color={colors.primary}
                        accent={colors.accent}
                      />
                    }
                  />
                ) : null}

                {osDetalhe.status !== 'CANCELADO' ? (
                  <AppButton
                    title="Cancelar O.S."
                    onPress={() => transitarStatus('CANCELADO')}
                    variant="danger"
                    size="md"
                  />
                ) : null}

                {osDetalhe.status === 'ORCAMENTO' || osDetalhe.status === 'CANCELADO' ? (
                  <AppButton
                    title="Excluir"
                    onPress={confirmarExclusaoOs}
                    variant="danger"
                    size="sm"
                  />
                ) : null}
              </View>
            </View>
          ) : etapaModalDetalhe === 'CONCLUIR' ? (
            /* Etapa 2 Inline: Confirmar Pagamento e Concluir (Sem segundo Modal!) */
            <View>
              <View
                style={[
                  styles.concluirHero,
                  { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.concluirHeroLabel, { color: colors.textSecondary }]}>
                  Valor Total a Receber
                </Text>
                <Text style={[styles.concluirHeroVal, TabularNums, { color: colors.primary }]}>
                  {formatCentavosToBRL(osDetalhe.valorTotalCentavos)}
                </Text>
              </View>

              <SelectInput
                label="Como o cliente pagou?"
                required
                leftIcon="meios-pagamento"
                value={meioConclusaoId}
                options={meiosPagamento.map((m) => ({
                  label: m.nome,
                  value: m.id,
                  subtitle:
                    m.taxaPercentualBps > 0
                      ? `Desconta ${formatBpsToPercentual(m.taxaPercentualBps)} da maquininha`
                      : m.tipo === 'FIADO'
                      ? 'Anota para cobrar depois no Fiado'
                      : 'Entra direto no seu Caixa',
                }))}
                onSelect={(val) => setMeioConclusaoId(Number(val))}
              />

              {meioConclusaoAtual?.tipo === 'FIADO' && !osDetalhe.clienteId ? (
                <SelectInput
                  label="Qual cliente vai pagar depois?"
                  required
                  leftIcon="clientes"
                  searchable
                  value={clienteConclusaoId ?? 0}
                  options={[
                    { label: 'Selecione um cliente...', value: 0 },
                    ...clientes.map((c) => ({
                      label: c.nome,
                      value: c.id,
                      subtitle:
                        c.limiteFiadoCentavos > 0
                          ? `Limite: ${formatCentavosToBRL(c.limiteFiadoCentavos)}`
                          : undefined,
                    })),
                  ]}
                  onSelect={(val) => setClienteConclusaoId(val === 0 ? null : Number(val))}
                />
              ) : null}

              {permiteParcelarConclusao ? (
                <SelectInput
                  label="Dividido em quantas vezes?"
                  leftIcon="vencimentos"
                  value={parcelasConclusao}
                  options={[1, 2, 3, 4, 6, 10, 12]
                    .filter((n) => n === 1 || Math.round(osDetalhe.valorTotalCentavos / n) >= 500)
                    .map((n) => ({
                      label: `${n}x de ${formatCentavosToBRL(
                        Math.round(osDetalhe.valorTotalCentavos / n),
                      )}`,
                      value: n,
                    }))}
                  onSelect={(val) => setParcelasConclusao(Number(val))}
                />
              ) : null}

              <View style={styles.actionsStack}>
                <AppButton
                  title="Concluir O.S."
                  onPress={confirmarConclusao}
                  loading={concluindo}
                  variant="primary"
                  size="lg"
                />
                <AppButton
                  title="Voltar"
                  onPress={() => setEtapaModalDetalhe('RESUMO')}
                  variant="ghost"
                  size="md"
                />
              </View>
            </View>
          ) : (
            /* Etapa 3 Inline: Confirmação e Compartilhamento Pós-Conclusão */
            <View>
              <View
                style={[
                  styles.concluirHero,
                  { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
                ]}
              >
                <AppIcon name="confirmar" size={28} color={colors.success} accent={colors.success} strokeWidth={2.5} />
                <Text style={[styles.concluirHeroLabel, { color: colors.success, marginTop: 8 }]}>
                  Serviço concluído e lançado!
                </Text>
                <Text style={[styles.concluirHeroVal, TabularNums, { color: colors.text }]}>
                  {formatCentavosToBRL(osDetalhe.valorTotalCentavos)}
                </Text>
                <Text style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 4 }}>
                  {osDetalhe.meioPagamentoNome} · {osDetalhe.clienteNome ?? 'Consumidor Balcão'}
                </Text>
              </View>

              <View style={styles.actionsStack}>
                <AppButton
                  title="Compartilhar Comprovante (PDF)"
                  onPress={() => gerarPdfOs(osDetalhe)}
                  loading={gerandoPdfOs}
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
                  onPress={() => compartilharOs(osDetalhe)}
                  variant="outline"
                  size="md"
                  icon={<Share2 size={15} color={colors.primary} />}
                />
                <AppButton
                  title="Fechar"
                  onPress={() => {
                    setModalDetalheAberto(false);
                    setEtapaModalDetalhe('RESUMO');
                    setOsDetalhe(null);
                  }}
                  variant="secondary"
                  size="md"
                />
              </View>
            </View>
          )}
          </FadeSlideIn>
        </AppModal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
  toolbarWrap: {
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 10,
  },
  osCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  osCode: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  obsPreview: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metaDate: {
    fontSize: 12,
  },
  totalVal: {
    fontSize: 16,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 14,
  },
  addItemCard: {
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 14,
  },
  twoCols: {
    flexDirection: 'row',
    gap: 10,
  },
  addedList: {
    marginBottom: 14,
  },
  addedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  addedName: {
    fontSize: 13,
    fontWeight: '700',
  },
  addedMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  addedSubtotal: {
    fontSize: 13,
    fontWeight: '800',
    marginRight: 6,
  },
  removeAddedBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detalheTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
  },
  sharePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  detalheObsText: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  timelineCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timelineTrackCol: {
    width: 16,
    alignItems: 'center',
    position: 'relative',
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    marginTop: 2,
    zIndex: 1,
  },
  timelineLine: {
    position: 'absolute',
    top: 14,
    bottom: -16,
    width: 2,
  },
  timelineLabel: {
    fontSize: 13,
  },
  itemsGroupCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 16,
  },
  detalheItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detalheItemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  detalheItemSub: {
    fontSize: 12,
    marginTop: 2,
  },
  detalheItemVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  detalheTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  detalheTotalLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  detalheTotalVal: {
    fontSize: 20,
    fontWeight: '800',
  },
  actionsStack: {
    gap: 10,
  },
  concluirHero: {
    alignItems: 'center',
    padding: 18,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 16,
  },
  concluirHeroLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  concluirHeroVal: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 4,
  },
});
