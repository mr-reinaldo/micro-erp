import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  Switch,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useDatabase } from '@/database';
import {
  ContaPagarRepository,
  type ContaPagarComDetalhes,
} from '@/repositories/conta-pagar.repository';
import { FornecedorRepository } from '@/repositories/fornecedor.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import type { MeioPagamento, Categoria, Fornecedor } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR, todayYMD, addDays, addMonthsYMD } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchToolbar } from '@/components/ui/search-toolbar';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { SelectInput } from '@/components/ui/select-input';
import { CurrencyInput, DateInput } from '@/components/ui/masked-inputs';
import { NotificationService } from '@/services/notification.service';

type FiltroStatus = 'ABERTO' | 'PAGO' | 'TODOS';
const PAGE_SIZE = 60;

export default function ContasPagarScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [contas, setContas] = useState<ContaPagarComDetalhes[]>([]);
  const [totalEmAbertoCentavos, setTotalEmAbertoCentavos] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [listaFornecedores, setListaFornecedores] = useState<Fornecedor[]>([]);
  const [listaCategorias, setListaCategorias] = useState<Categoria[]>([]);
  const [filtro, setFiltro] = useState<FiltroStatus>('ABERTO');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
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

  // Modal de Nova / Editar Conta
  const [modalContaAberto, setModalContaAberto] = useState(false);
  const [contaEditando, setContaEditando] = useState<ContaPagarComDetalhes | null>(null);
  const [descricao, setDescricao] = useState('');
  const [valorCentavos, setValorCentavos] = useState(0);
  const [dataVencimentoYMD, setDataVencimentoYMD] = useState(() => addDays(todayYMD(), 7));
  const [dataValida, setDataValida] = useState(true);
  const [fornecedorId, setFornecedorId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [recorrenteMensal, setRecorrenteMensal] = useState(false);
  const [observacoes, setObservacoes] = useState('');
  const [salvandoConta, setSalvandoConta] = useState(false);

  // Modal de Registro de Quitação
  const [modalPagarAberto, setModalPagarAberto] = useState(false);
  const [contaPagarSelecionada, setContaPagarSelecionada] =
    useState<ContaPagarComDetalhes | null>(null);
  const [meioPagamentoId, setMeioPagamentoId] = useState<number | null>(null);
  const [dataQuitacaoYMD, setDataQuitacaoYMD] = useState(() => todayYMD());
  const [dataQuitacaoValida, setDataQuitacaoValida] = useState(true);
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);

  const carregarAuxiliares = useCallback(async () => {
    try {
      const fornRepo = new FornecedorRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);
      const catRepo = new CategoriaRepository(db);

      const [meios, forns, cats] = await Promise.all([
        meioRepo.listar(true),
        fornRepo.listar({ limit: 300 }),
        catRepo.listar('DESPESA'),
      ]);

      const meiosValidos = meios.filter((m) => m.tipo !== 'FIADO');
      setMeiosPagamento(meiosValidos);
      setListaFornecedores(forns);
      setListaCategorias(cats);

      if (meiosValidos.length > 0) {
        setMeioPagamentoId((prev) => prev ?? meiosValidos[0].id);
      }
    } catch (err) {
      console.error('[ContasPagar] Erro ao carregar auxiliares:', err);
    }
  }, [db]);

  const carregarContas = useCallback(async () => {
    try {
      const repo = new ContaPagarRepository(db);
      const statusParam = filtro === 'TODOS' ? undefined : filtro;

      const [rows, resumoAberto] = await Promise.all([
        repo.listarComDetalhes({
          status: statusParam,
          query: buscaDebounced,
          limit: PAGE_SIZE,
          offset: 0,
        }),
        repo.obterResumoAberto(),
      ]);

      setContas(rows);
      setTotalEmAbertoCentavos(resumoAberto.totalAbertoCentavos);
      setHasMore(rows.length === PAGE_SIZE);
    } catch (err) {
      console.error('[ContasPagar] Erro ao carregar contas:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtro, buscaDebounced]);

  useFocusEffect(
    useCallback(() => {
      carregarAuxiliares();
      carregarContas();
    }, [carregarAuxiliares, carregarContas]),
  );

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const repo = new ContaPagarRepository(db);
      const mais = await repo.listarComDetalhes({
        status: filtro === 'TODOS' ? undefined : filtro,
        query: buscaDebounced,
        limit: PAGE_SIZE,
        offset: contas.length,
      });
      setContas((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário de paginação
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarContas();
  };

  const abrirModalNovo = () => {
    setContaEditando(null);
    setDescricao('');
    setValorCentavos(0);
    setDataVencimentoYMD(addDays(todayYMD(), 7));
    setDataValida(true);
    setFornecedorId(null);
    setCategoriaId(null);
    setRecorrenteMensal(false);
    setObservacoes('');
    setModalContaAberto(true);
  };

  const abrirModalEditar = (conta: ContaPagarComDetalhes) => {
    setContaEditando(conta);
    setDescricao(conta.descricao);
    setValorCentavos(conta.valorCentavos);
    setDataVencimentoYMD(conta.dataVencimento.slice(0, 10));
    setDataValida(true);
    setFornecedorId(conta.fornecedorId);
    setCategoriaId(conta.categoriaId);
    setRecorrenteMensal(Boolean(conta.recorrenteMensal));
    setObservacoes(conta.observacoes ?? '');
    setModalContaAberto(true);
  };

  const salvarConta = async () => {
    if (!descricao.trim()) {
      Alert.alert('Validação', 'Informe a descrição da despesa ou compromisso.');
      return;
    }
    if (valorCentavos <= 0) {
      Alert.alert('Validação', 'Informe um valor maior que zero.');
      return;
    }
    if (!dataValida || !dataVencimentoYMD) {
      Alert.alert('Validação', 'Informe uma data de vencimento válida no formato DD/MM/AAAA.');
      return;
    }

    try {
      setSalvandoConta(true);
      const repo = new ContaPagarRepository(db);

      if (contaEditando) {
        await repo.atualizar(contaEditando.id, {
          descricao: descricao.trim(),
          valorCentavos,
          dataVencimento: dataVencimentoYMD,
          fornecedorId: fornecedorId || null,
          categoriaId: categoriaId || null,
          recorrenteMensal,
          observacoes: observacoes.trim() || null,
        });
      } else {
        await repo.criar({
          descricao: descricao.trim(),
          valorCentavos,
          dataVencimento: dataVencimentoYMD,
          fornecedorId: fornecedorId || null,
          categoriaId: categoriaId || null,
          recorrenteMensal,
          observacoes: observacoes.trim() || undefined,
          status: 'ABERTO',
        });
      }

      setModalContaAberto(false);
      carregarContas();
      NotificationService.sincronizarAgendamentosLocais(db).catch(() => {});
    } catch (err: any) {
      Alert.alert('Erro ao salvar conta', err.message ?? String(err));
    } finally {
      setSalvandoConta(false);
    }
  };

  const abrirModalPagar = (conta: ContaPagarComDetalhes) => {
    setContaPagarSelecionada(conta);
    setDataQuitacaoYMD(todayYMD());
    setDataQuitacaoValida(true);
    setModalPagarAberto(true);
  };

  const confirmarPagamento = async () => {
    if (!contaPagarSelecionada) return;
    if (!meioPagamentoId) {
      Alert.alert('Atenção', 'Escolha como você pagou essa conta.');
      return;
    }
    if (!dataQuitacaoValida || !dataQuitacaoYMD) {
      Alert.alert('Atenção', 'Informe uma data de pagamento válida (DD/MM/AAAA).');
      return;
    }

    try {
      setSalvandoPagamento(true);
      const repo = new ContaPagarRepository(db);

      await repo.pagarConta({
        contaId: contaPagarSelecionada.id,
        valorPagoCentavos: contaPagarSelecionada.valorCentavos,
        meioPagamentoId,
        dataPagamento: dataQuitacaoYMD,
        observacoes: `Registro de quitação: ${contaPagarSelecionada.descricao}`,
      });

      const eraRecorrente = contaPagarSelecionada.recorrenteMensal;
      const proxVenc = addMonthsYMD(contaPagarSelecionada.dataVencimento, 1);
      const descQuitada = contaPagarSelecionada.descricao;

      setModalPagarAberto(false);
      setContaPagarSelecionada(null);
      await carregarContas();
      NotificationService.sincronizarAgendamentosLocais(db).catch(() => {});

      if (eraRecorrente) {
        Alert.alert(
          'Conta Paga & Próximo Mês Criado',
          `A saída foi anotada no seu Caixa e a conta do próximo mês já ficou agendada para ${formatDateBR(proxVenc)}.`,
        );
      } else {
        exibirFeedback(`"${descQuitada}" marcada como paga e lançada no Caixa.`);
      }
    } catch (err: any) {
      Alert.alert('Erro ao marcar como paga', err.message ?? String(err));
    } finally {
      setSalvandoPagamento(false);
    }
  };

  const confirmarExclusao = (conta: ContaPagarComDetalhes) => {
    if (conta.status === 'PAGO') {
      Alert.alert(
        'Conta já Paga',
        'Contas que já foram pagas ficam salvas no seu histórico para não bagunçar o saldo do Caixa.',
      );
      return;
    }

    Alert.alert('Remover Conta', `Deseja remover a conta "${conta.descricao}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          try {
            const repo = new ContaPagarRepository(db);
            await repo.softDelete(conta.id);
            carregarContas();
          } catch (err: any) {
            Alert.alert('Erro ao excluir', err.message ?? String(err));
          }
        },
      },
    ]);
  };

  const hoje = todayYMD();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Contas a Pagar"
        onBack={() => router.back()}
        actionLabel="Nova"
        onAction={abrirModalNovo}
        noBorder
      />

      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.card, borderColor: colors.border },
          Shadows.card,
        ]}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
            Total a pagar
          </Text>
          <Text
            style={[styles.summaryValue, TabularNums, { color: colors.danger }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
          >
            {formatCentavosToBRL(totalEmAbertoCentavos)}
          </Text>
        </View>

        <View style={[styles.summaryIconBox, { backgroundColor: colors.dangerSoft }]}>
          <AppIcon name="contas-pagar" size={20} color={colors.danger} accent={colors.accent} />
        </View>
      </View>

      <View style={styles.filterSection}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar conta..."
        />
        <SelectInput
          compact
          leftIcon="filtrar"
          value={filtro}
          options={[
            { label: 'Em aberto', value: 'ABERTO' },
            { label: 'Já pagas', value: 'PAGO' },
            { label: 'Todas', value: 'TODOS' },
          ]}
          onSelect={(val) => setFiltro(val as FiltroStatus)}
        />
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

      {loading ? (
        <LoadingState message="Carregando suas contas..." />
      ) : contas.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="contas-pagar" size={32} color={colors.primary} accent={colors.accent} />}
          title={filtro === 'ABERTO' ? 'Nenhuma conta pendente' : 'Nenhuma conta encontrada'}
          description="Toque em '+ Nova' lá em cima para anotar aluguel, luz, DAS do MEI ou boletos de fornecedores."
        />
      ) : (
        <FlatList
          data={contas}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const isPago = item.status === 'PAGO';
            const isVencida = !isPago && item.dataVencimento.slice(0, 10) < hoje;

            return (
              <View
                style={[
                  styles.contaCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.contaTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.descricao}
                      </Text>
                      {item.recorrenteMensal ? (
                        <View style={[styles.recBadge, { backgroundColor: colors.primarySoft }]}>
                          <Text style={[styles.recBadgeText, { color: colors.primary }]}>Mensal</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.contaMeta, { color: colors.textSecondary }]}>
                      Vence: {formatDateBR(item.dataVencimento)}
                      {isPago && item.dataPagamento ? ` · Paga em ${formatDateBR(item.dataPagamento)}` : ''}
                      {item.fornecedorNome ? ` · ${item.fornecedorNome}` : ''}
                      {item.categoriaNome ? ` · ${item.categoriaNome}` : ''}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.contaValue,
                        TabularNums,
                        { color: isPago ? colors.success : colors.text },
                      ]}
                    >
                      {formatCentavosToBRL(item.valorCentavos)}
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: isPago
                            ? colors.successSoft
                            : isVencida
                            ? colors.dangerSoft
                            : colors.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          {
                            color: isPago
                              ? colors.success
                              : isVencida
                              ? colors.danger
                              : colors.warning,
                          },
                        ]}
                      >
                        {isPago ? 'Paga' : isVencida ? 'Atrasada' : 'A vencer'}
                      </Text>
                    </View>
                  </View>
                </View>

                {!isPago ? (
                  <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                    <TouchableOpacity
                      style={[styles.payBtn, { backgroundColor: colors.primary }]}
                      activeOpacity={0.78}
                      onPress={() => abrirModalPagar(item)}
                    >
                      <AppIcon name="confirmar" size={14} color={colors.onPrimary} accent={colors.onPrimary} strokeWidth={2.4} />
                      <Text style={[styles.payBtnText, { color: colors.onPrimary }]} numberOfLines={1}>
                        Pagar
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: colors.backgroundElement }]}
                      activeOpacity={0.72}
                      onPress={() => abrirModalEditar(item)}
                    >
                      <AppIcon name="editar" size={15} color={colors.text} accent={colors.accent} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: colors.dangerSoft }]}
                      activeOpacity={0.72}
                      onPress={() => confirmarExclusao(item)}
                    >
                      <AppIcon name="excluir" size={15} color={colors.danger} accent={colors.danger} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {/* Modal: Nova / Editar Conta */}
      <AppModal
        visible={modalContaAberto}
        onClose={() => setModalContaAberto(false)}
        title={contaEditando ? 'Editar Conta' : 'Nova Conta para Pagar'}
        subtitle="Anote o valor e a data para o app te lembrar"
        closeOnBackdrop={false}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>O que é essa conta? *</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: DAS do MEI, Aluguel, Conta de luz..."
          placeholderTextColor={colors.textMuted}
          value={descricao}
          onChangeText={setDescricao}
        />

        <CurrencyInput
          label="Valor da Conta"
          required
          large
          centavos={valorCentavos}
          onChangeCentavos={setValorCentavos}
        />

        <DateInput
          label="Data de Vencimento"
          required
          showQuickPresets
          valueYMD={dataVencimentoYMD}
          onChangeYMD={(ymd, valido) => {
            setDataVencimentoYMD(ymd);
            setDataValida(valido);
          }}
        />

        {listaFornecedores.length > 0 ? (
          <SelectInput
            label="Fornecedor (Opcional)"
            leftIcon="fornecedores"
            searchable
            value={fornecedorId ?? ''}
            options={[
              { label: 'Sem fornecedor vinculado', value: '' },
              ...listaFornecedores.map((f) => ({
                label: f.nome,
                value: f.id,
              })),
            ]}
            onSelect={(val) => setFornecedorId(val === '' ? null : Number(val))}
          />
        ) : null}

        {listaCategorias.length > 0 ? (
          <SelectInput
            label="Categoria de Despesa"
            leftIcon="categorias"
            value={categoriaId ?? ''}
            options={[
              { label: 'Sem categoria', value: '' },
              ...listaCategorias.map((c) => ({
                label: c.nome,
                value: c.id,
                color: c.corHex ?? undefined,
              })),
            ]}
            onSelect={(val) => setCategoriaId(val === '' ? null : Number(val))}
          />
        ) : null}

        <View
          style={[
            styles.recSwitchBox,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.recSwitchTitle, { color: colors.text }]}>
              Conta que repete todo mês
            </Text>
            <Text style={[styles.recSwitchDesc, { color: colors.textSecondary }]}>
              Ex: aluguel, internet, luz ou DAS do MEI. Quando você marcar como paga, o app já cria a do mês que vem.
            </Text>
          </View>
          <Switch
            value={recorrenteMensal}
            onValueChange={setRecorrenteMensal}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
          />
        </View>

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Observação (Opcional)</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Código do boleto ou anotação"
          placeholderTextColor={colors.textMuted}
          value={observacoes}
          onChangeText={setObservacoes}
        />

        <AppButton
          title={contaEditando ? 'Salvar Alterações' : 'Salvar Conta'}
          onPress={salvarConta}
          loading={salvandoConta}
          variant="primary"
          size="lg"
        />
      </AppModal>

      {/* Modal: Marcar Conta como Paga */}
      <AppModal
        visible={modalPagarAberto}
        onClose={() => setModalPagarAberto(false)}
        title="Marcar Conta como Paga"
        subtitle={contaPagarSelecionada?.descricao}
        closeOnBackdrop={false}
      >
        {contaPagarSelecionada ? (
          <View>
            <View
              style={[
                styles.quitarHero,
                { backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.quitarHeroLabel, { color: colors.textSecondary }]}>
                Valor que vai sair do seu Caixa
              </Text>
              <Text style={[styles.quitarHeroVal, TabularNums, { color: colors.danger }]}>
                {formatCentavosToBRL(contaPagarSelecionada.valorCentavos)}
              </Text>
              {contaPagarSelecionada.recorrenteMensal ? (
                <Text style={[styles.recHint, { color: colors.primary }]}>
                  Conta mensal: a do próximo mês será criada para{' '}
                  {formatDateBR(addMonthsYMD(contaPagarSelecionada.dataVencimento, 1))}
                </Text>
              ) : null}
            </View>

            <DateInput
              label="Em que dia você pagou?"
              required
              showQuickPresets
              valueYMD={dataQuitacaoYMD}
              onChangeYMD={(ymd, valido) => {
                setDataQuitacaoYMD(ymd);
                setDataQuitacaoValida(valido);
              }}
            />

            <SelectInput
              label="Pagou com o quê?"
              required
              leftIcon="meios-pagamento"
              value={meioPagamentoId}
              options={meiosPagamento.map((m) => ({
                label: m.nome,
                value: m.id,
              }))}
              onSelect={(val) => setMeioPagamentoId(Number(val))}
            />

            <AppButton
              title="Confirmar Conta Paga"
              onPress={confirmarPagamento}
              loading={salvandoPagamento}
              variant="primary"
              size="lg"
            />
          </View>
        ) : null}
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 16,
    borderRadius: Radius.xl,
    borderWidth: 1,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 2,
  },
  summaryIconBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSection: {
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 10,
  },
  contaCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contaTitle: {
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  recBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  recBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  contaMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  contaValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  statusPill: {
    marginTop: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  payBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  payBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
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
  recSwitchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 14,
  },
  recSwitchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  recSwitchDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  quitarHero: {
    alignItems: 'center',
    padding: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 16,
  },
  quitarHeroLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  quitarHeroVal: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 4,
  },
  recHint: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
    textAlign: 'center',
  },
});
