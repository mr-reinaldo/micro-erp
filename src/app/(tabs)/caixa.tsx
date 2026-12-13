import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Alert,
  Share,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Share2, ChevronRight } from 'lucide-react-native';
import { useDatabase } from '@/database';
import {
  CaixaRepository,
  type TipoCaixaEnum,
  type OrigemCaixaEnum,
  type FechamentoMeioPagamento,
} from '@/repositories/caixa.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { LancamentoCaixa, MeioPagamento } from '@/database/types';
import { formatCentavosToBRL, formatBpsToPercentual } from '@/utils/currency';
import {
  formatDateBR,
  getPeriodRangeISO,
  type FiltroPeriodo,
} from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { FadeSlideIn, ScalePressable } from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { FileExportService } from '@/services/file-export.service';

type FiltroTipo = 'TODOS' | 'ENTRADA' | 'SAIDA';
type OperacaoManualPreset = 'SUPRIMENTO' | 'SANGRIA' | 'DESPESA';

export default function CaixaScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();

  const [lancamentos, setLancamentos] = useState<LancamentoCaixa[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [periodo, setPeriodo] = useState<FiltroPeriodo>('TUDO');
  const [filtro, setFiltro] = useState<FiltroTipo>('TODOS');
  const [filtroAberto, setFiltroAberto] = useState<'PERIODO' | 'TIPO' | null>(null);
  const [resumo, setResumo] = useState({
    totalEntradasCentavos: 0,
    totalSaidasCentavos: 0,
    saldoLiquidoCentavos: 0,
  });

  // Modal Novo Lançamento Manual (Única ação primária no cabeçalho)
  const [modalAberto, setModalAberto] = useState(false);
  const [operacaoPreset, setOperacaoPreset] = useState<OperacaoManualPreset>('SUPRIMENTO');
  const [descricao, setDescricao] = useState('');
  const [valorCentavos, setValorCentavos] = useState(0);
  const [meioPagamentoId, setMeioPagamentoId] = useState<number | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

  // Modal Fechamento de Caixa
  const [modalFechamentoAberto, setModalFechamentoAberto] = useState(false);
  const [fechamentoMeios, setFechamentoMeios] = useState<FechamentoMeioPagamento[]>([]);

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);
      const { dataInicio, dataFim } = getPeriodRangeISO(periodo);

      const PAGE_SIZE = 80;
      const [lista, dadosResumo, listaMeios] = await Promise.all([
        caixaRepo.listar({
          limit: PAGE_SIZE,
          offset: 0,
          dataInicio,
          dataFim,
          tipo: filtro === 'TODOS' ? undefined : filtro,
        }),
        caixaRepo.obterResumoPeriodo(dataInicio, dataFim),
        meioRepo.listar(true),
      ]);

      setLancamentos(lista);
      setHasMore(lista.length === PAGE_SIZE);
      setResumo(dadosResumo);
      setMeiosPagamento(listaMeios);

      const meiosSemFiado = listaMeios.filter((m) => m.tipo !== 'FIADO');
      if (meiosSemFiado.length > 0 && !meioPagamentoId) {
        setMeioPagamentoId(meiosSemFiado[0].id);
      }
    } catch (err) {
      console.error('[Caixa] Erro ao carregar lançamentos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtro, periodo, meioPagamentoId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados]),
  );

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const caixaRepo = new CaixaRepository(db);
      const { dataInicio, dataFim } = getPeriodRangeISO(periodo);
      const mais = await caixaRepo.listar({
        limit: 80,
        offset: lancamentos.length,
        dataInicio,
        dataFim,
        tipo: filtro === 'TODOS' ? undefined : filtro,
      });
      setLancamentos((prev) => [...prev, ...mais]);
      setHasMore(mais.length === 80);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const abrirModalNovoLancamento = () => {
    setOperacaoPreset('SUPRIMENTO');
    setDescricao('');
    setValorCentavos(0);
    setMeioPagamentoId(meiosValidos[0]?.id);
    setModalAberto(true);
  };

  const abrirFechamento = async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const { dataInicio, dataFim } = getPeriodRangeISO(periodo);
      const dados = await caixaRepo.obterFechamentoPorMeioPagamento(dataInicio, dataFim);
      setFechamentoMeios(dados);
      setModalFechamentoAberto(true);
    } catch (err: any) {
      Alert.alert('Erro', err.message ?? 'Não foi possível consolidar o fechamento de caixa.');
    }
  };

  const compartilharFechamento = async () => {
    try {
      const linhasMeios = fechamentoMeios
        .map(
          (f) =>
            `• ${f.meioNome}: +${formatCentavosToBRL(f.totalEntradasCentavos)} | -${formatCentavosToBRL(f.totalSaidasCentavos)} = ${formatCentavosToBRL(f.saldoLiquidoCentavos)} (${f.totalLancamentos} mov.)`,
        )
        .join('\n');

      const msg = [
        `*RESUMO DO CAIXA — MICRO ERP*`,
        `Data: ${formatDateBR(new Date().toISOString())}`,
        `---------------------------------`,
        `Entrou: ${formatCentavosToBRL(resumo.totalEntradasCentavos)}`,
        `Saiu: ${formatCentavosToBRL(resumo.totalSaidasCentavos)}`,
        `Sobrou no Caixa: ${formatCentavosToBRL(resumo.saldoLiquidoCentavos)}`,
        `---------------------------------`,
        `*Por Forma de Pagamento:*`,
        linhasMeios || 'Nenhuma movimentação registrada no período.',
      ].join('\n');

      await Share.share({ message: msg });
    } catch (err: any) {
      Alert.alert('Erro ao compartilhar', err.message ?? String(err));
    }
  };

  const gerarPdfFechamento = async () => {
    try {
      setGerandoPdf(true);
      const estab = await AppSettingsService.getAuthUser();
      const labelPeriodo =
        periodo === 'HOJE'
          ? 'Hoje'
          : periodo === '7D'
          ? 'Últimos 7 dias'
          : periodo === 'MES'
          ? 'Mês atual'
          : 'Todo o histórico';

      const html = FileExportService.gerarHtmlFechamentoCaixa({
        estabelecimento: estab,
        periodoLabel: labelPeriodo,
        totalEntradasCentavos: resumo.totalEntradasCentavos,
        totalSaidasCentavos: resumo.totalSaidasCentavos,
        saldoLiquidoCentavos: resumo.saldoLiquidoCentavos,
        porMeio: fechamentoMeios,
      });

      await FileExportService.gerarECompartilharPdf({
        nomeArquivo: `Fechamento_Caixa_${new Date().toISOString().slice(0, 10)}.pdf`,
        html,
        tituloDialogo: 'Demonstrativo de Fechamento (PDF)',
      });
    } catch (err: any) {
      Alert.alert('Demonstrativo PDF', err.message ?? String(err));
    } finally {
      setGerandoPdf(false);
    }
  };

  const salvarLancamento = async () => {
    if (!descricao.trim()) {
      Alert.alert('Validação', 'Informe uma descrição para o lançamento.');
      return;
    }
    if (valorCentavos <= 0) {
      Alert.alert('Validação', 'Informe um valor maior que zero.');
      return;
    }
    if (!meioPagamentoId) {
      Alert.alert('Validação', 'Selecione o meio/conta de pagamento.');
      return;
    }

    const tipo: TipoCaixaEnum = operacaoPreset === 'SUPRIMENTO' ? 'ENTRADA' : 'SAIDA';
    const origem: OrigemCaixaEnum =
      operacaoPreset === 'SUPRIMENTO'
        ? 'APORTE'
        : operacaoPreset === 'SANGRIA'
        ? 'SANGRIA'
        : 'DESPESA_AVULSA';

    try {
      setSalvando(true);
      const caixaRepo = new CaixaRepository(db);

      await caixaRepo.registrar({
        tipo,
        origem,
        descricao: descricao.trim(),
        valorBrutoCentavos: valorCentavos,
        valorLiquidoCentavos: valorCentavos,
        meioPagamentoId,
      });

      setModalAberto(false);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao registrar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (item: LancamentoCaixa) => {
    if (item.registroVendaId) {
      Alert.alert(
        'Venda anotada pelo PDV',
        'Essa entrada veio de uma venda. Se quiser cancelar a venda e devolver os itens ao estoque, vá na aba Vender > Histórico.',
        [{ text: 'Entendi' }],
      );
      return;
    }

    Alert.alert(
      'Apagar Anotação',
      `Deseja apagar "${item.descricao}" (${formatCentavosToBRL(item.valorLiquidoCentavos)}) do seu caixa?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              const caixaRepo = new CaixaRepository(db);
              await caixaRepo.removerLancamento(item.id);
              carregarDados();
            } catch (err: any) {
              Alert.alert('Erro ao excluir', err.message ?? String(err));
            }
          },
        },
      ],
    );
  };

  const getOrigemLabel = (origem: string) => {
    switch (origem) {
      case 'VENDA_AVISTA':
        return 'Venda';
      case 'APORTE':
        return 'Entrada avulsa';
      case 'SANGRIA':
        return 'Retirada';
      case 'DESPESA_AVULSA':
        return 'Gasto do dia';
      case 'PAGAMENTO_CONTA':
        return 'Conta paga';
      case 'RECEBIMENTO_FIADO':
        return 'Recebido do fiado';
      default:
        return origem.replace('_', ' ');
    }
  };

  const meiosValidos = meiosPagamento.filter((m) => m.tipo !== 'FIADO');

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Caixa"
        actionLabel="Anotar"
        onAction={abrirModalNovoLancamento}
        noBorder
      />

      {/* Atalhos Financeiros Integrados (Inspirado no mockup 5 · Caixa: Extrato | A receber | A pagar) */}
      <View style={styles.financeNavRow}>
        <View
          style={[
            styles.financeNavActive,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
          ]}
        >
          <AppIcon name="livro-caixa" size={15} color={colors.primary} accent={colors.accent} />
          <Text style={[styles.financeNavActiveText, { color: colors.primary }]}>Extrato</Text>
        </View>

        <ScalePressable
          containerStyle={styles.financeNavWrap}
          activeScale={0.96}
          style={[
            styles.financeNavBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push('/fiado')}
        >
          <AppIcon name="contas-receber" size={15} color={colors.textSecondary} accent={colors.accent} />
          <Text style={[styles.financeNavText, { color: colors.text }]}>A receber</Text>
          <ChevronRight size={13} color={colors.textMuted} />
        </ScalePressable>

        <ScalePressable
          containerStyle={styles.financeNavWrap}
          activeScale={0.96}
          style={[
            styles.financeNavBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push('/contas-pagar')}
        >
          <AppIcon name="contas-pagar" size={15} color={colors.textSecondary} accent={colors.accent} />
          <Text style={[styles.financeNavText, { color: colors.text }]}>A pagar</Text>
          <ChevronRight size={13} color={colors.textMuted} />
        </ScalePressable>
      </View>

      {/* Resumo Financeiro Limpo (100% compatível com Light e Dark Mode) */}
      <FadeSlideIn duration={220} distance={10} triggerKey={periodo}>
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.card, borderColor: colors.border },
          Shadows.card,
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Saldo em Caixa</Text>
            <Text
              style={[
                styles.saldoValue,
                TabularNums,
                { color: resumo.saldoLiquidoCentavos >= 0 ? colors.text : colors.danger },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCentavosToBRL(resumo.saldoLiquidoCentavos)}
            </Text>
          </View>

          <ScalePressable
            activeScale={0.95}
            style={[
              styles.fechamentoBtn,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
            ]}
            onPress={abrirFechamento}
          >
            <AppIcon name="auditoria" size={16} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.fechamentoBtnText, { color: colors.primary }]}>Resumo</Text>
          </ScalePressable>
        </View>

        <View style={[styles.inOutRow, { backgroundColor: colors.backgroundElement }]}>
          <View style={styles.inOutCol}>
            <Text style={[styles.inOutLabel, { color: colors.textSecondary }]}>Entradas</Text>
            <Text
              style={[styles.inOutValue, TabularNums, { color: colors.success }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              + {formatCentavosToBRL(resumo.totalEntradasCentavos)}
            </Text>
          </View>

          <View style={[styles.inOutDivider, { backgroundColor: colors.border }]} />

          <View style={styles.inOutCol}>
            <Text style={[styles.inOutLabel, { color: colors.textSecondary }]}>Saídas</Text>
            <Text
              style={[styles.inOutValue, TabularNums, { color: colors.danger }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              − {formatCentavosToBRL(resumo.totalSaidasCentavos)}
            </Text>
          </View>
        </View>
      </View>
      </FadeSlideIn>

      {/* Filtros Compactos via SelectInput (Período + Tipo) */}
      <View style={styles.filtersRow}>
        <View style={filtroAberto === 'PERIODO' ? styles.filterExpanded : styles.filterHalf}>
          <SelectInput
            compact
            leftIcon="vencimentos"
            value={periodo}
            isOpen={filtroAberto === 'PERIODO'}
            onOpenChange={(open) => setFiltroAberto(open ? 'PERIODO' : null)}
            options={[
              { label: 'Todo período', value: 'TUDO' },
              { label: 'Hoje', value: 'HOJE' },
              { label: 'Últimos 7 dias', value: '7D' },
              { label: 'Este mês', value: 'MES' },
            ]}
            onSelect={(val) => setPeriodo(val as FiltroPeriodo)}
          />
        </View>
        <View style={filtroAberto === 'TIPO' ? styles.filterExpanded : styles.filterHalf}>
          <SelectInput
            compact
            leftIcon="filtrar"
            value={filtro}
            isOpen={filtroAberto === 'TIPO'}
            onOpenChange={(open) => setFiltroAberto(open ? 'TIPO' : null)}
            options={[
              { label: 'Todos tipos', value: 'TODOS' },
              { label: 'Entradas (+)', value: 'ENTRADA' },
              { label: 'Saídas (−)', value: 'SAIDA' },
            ]}
            onSelect={(val) => setFiltro(val as FiltroTipo)}
          />
        </View>
      </View>

      {/* Extrato Cronológico */}
      {loading ? (
        <LoadingState message="Carregando seu caixa..." />
      ) : lancamentos.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="livro-caixa" size={32} color={colors.primary} accent={colors.accent} />}
          title="Nenhuma movimentação aqui"
          description="Toque em '+ Anotar' lá em cima para registrar troco inicial, gastos rápidos ou retiradas."
        />
      ) : (
        <FlatList
          data={lancamentos}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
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
            const isEntrada = item.tipo === 'ENTRADA';
            return (
              <View
                style={[
                  styles.transactionCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View
                  style={[
                    styles.transIcon,
                    { backgroundColor: isEntrada ? colors.successSoft : colors.dangerSoft },
                  ]}
                >
                  <AppIcon
                    name={isEntrada ? 'entrada' : 'saida'}
                    size={18}
                    color={isEntrada ? colors.success : colors.danger}
                    accent={isEntrada ? colors.success : colors.danger}
                    strokeWidth={2.2}
                  />
                </View>

                <View style={styles.transInfo}>
                  <Text style={[styles.transDesc, { color: colors.text }]} numberOfLines={1}>
                    {item.descricao}
                  </Text>
                  <Text style={[styles.transDate, { color: colors.textSecondary }]}>
                    {formatDateBR(item.dataLancamento)} · {getOrigemLabel(item.origem)}
                  </Text>
                </View>

                <View style={styles.transRight}>
                  <Text
                    style={[
                      styles.transAmount,
                      TabularNums,
                      { color: isEntrada ? colors.success : colors.danger },
                    ]}
                    numberOfLines={1}
                  >
                    {isEntrada ? '+' : '−'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                  </Text>

                  {!item.registroVendaId ? (
                    <TouchableOpacity
                      style={[styles.transDeleteBtn, { backgroundColor: colors.dangerSoft }]}
                      activeOpacity={0.7}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      onPress={() => confirmarExclusao(item)}
                    >
                      <AppIcon name="excluir" size={14} color={colors.danger} accent={colors.danger} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Modal: Anotar no Caixa */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title="Anotar no Caixa"
        subtitle="Registre uma entrada avulsa, gasto do dia ou retirada"
        closeOnBackdrop={false}
      >
        <SelectInput
          label="O que você quer anotar?"
          required
          leftIcon="livro-caixa"
          value={operacaoPreset}
          options={[
            {
              label: 'Entrada avulsa / Troco (+)',
              value: 'SUPRIMENTO',
              subtitle: 'Dinheiro colocado no caixa ou entrada extra',
            },
            {
              label: 'Gasto do dia (−)',
              value: 'DESPESA',
              subtitle: 'Compra rápida do dia a dia (embalagem, frete, café...)',
            },
            {
              label: 'Retirada pessoal / Guardar dinheiro (−)',
              value: 'SANGRIA',
              subtitle: 'Dinheiro tirado do caixa por você ou guardado',
            },
          ]}
          onSelect={(val) => setOperacaoPreset(val as OperacaoManualPreset)}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>O que foi? *</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder={
            operacaoPreset === 'SUPRIMENTO'
              ? 'Ex: Troco colocado de manhã'
              : operacaoPreset === 'SANGRIA'
              ? 'Ex: Retirada pessoal da semana'
              : 'Ex: Compra de sacolas e fita'
          }
          placeholderTextColor={colors.textMuted}
          value={descricao}
          onChangeText={setDescricao}
        />

        <CurrencyInput
          label="Valor"
          required
          large
          centavos={valorCentavos}
          onChangeCentavos={setValorCentavos}
        />

        {meiosValidos.length > 0 ? (
          <SelectInput
            label="Entrou ou saiu de onde?"
            leftIcon="meios-pagamento"
            value={meioPagamentoId}
            options={meiosValidos.map((meio) => ({
              label: meio.nome,
              value: meio.id,
              subtitle:
                meio.taxaPercentualBps > 0
                  ? `Taxa da maquininha: ${formatBpsToPercentual(meio.taxaPercentualBps)}`
                  : undefined,
            }))}
            onSelect={(val) => setMeioPagamentoId(Number(val))}
          />
        ) : null}

        <View style={styles.modalActions}>
          <AppButton
            title={
              operacaoPreset === 'SUPRIMENTO'
                ? 'Salvar Entrada'
                : 'Salvar Saída'
            }
            onPress={salvarLancamento}
            loading={salvando}
            variant={operacaoPreset === 'SUPRIMENTO' ? 'primary' : 'danger'}
            size="lg"
          />
        </View>
      </AppModal>

      {/* Modal: Resumo do Caixa */}
      <AppModal
        visible={modalFechamentoAberto}
        onClose={() => setModalFechamentoAberto(false)}
        title="Resumo do Caixa"
        subtitle={`Separado por forma de pagamento · ${formatDateBR(new Date().toISOString())}`}
      >
        <View
          style={[
            styles.fechamentoHero,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.fechamentoHeroLabel, { color: colors.textSecondary }]}>
            Sobrou no Caixa
          </Text>
          <Text
            style={[
              styles.fechamentoHeroValue,
              TabularNums,
              { color: resumo.saldoLiquidoCentavos >= 0 ? colors.primary : colors.danger },
            ]}
          >
            {formatCentavosToBRL(resumo.saldoLiquidoCentavos)}
          </Text>

          <View style={[styles.fechamentoSubRow, { borderTopColor: colors.border }]}>
            <View style={styles.fechamentoSubItem}>
              <Text style={[styles.fechamentoSubLabel, { color: colors.textSecondary }]}>Entrou</Text>
              <Text style={[styles.fechamentoSubValue, TabularNums, { color: colors.success }]}>
                {formatCentavosToBRL(resumo.totalEntradasCentavos)}
              </Text>
            </View>
            <View style={[styles.fechamentoSubDivider, { backgroundColor: colors.border }]} />
            <View style={styles.fechamentoSubItem}>
              <Text style={[styles.fechamentoSubLabel, { color: colors.textSecondary }]}>Saiu</Text>
              <Text style={[styles.fechamentoSubValue, TabularNums, { color: colors.danger }]}>
                {formatCentavosToBRL(resumo.totalSaidasCentavos)}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.fechamentoSectionTitle, { color: colors.text }]}>
          Por Forma de Pagamento
        </Text>

        {fechamentoMeios.length === 0 ? (
          <Text style={[styles.fechamentoEmpty, { color: colors.textSecondary }]}>
            Nenhuma movimentação registrada neste período.
          </Text>
        ) : (
          <View style={styles.fechamentoMeiosList}>
            {fechamentoMeios.map((item) => (
              <View
                key={item.meioPagamentoId}
                style={[
                  styles.fechamentoMeioCard,
                  { backgroundColor: colors.backgroundElement, borderColor: colors.border },
                ]}
              >
                <View style={styles.fechamentoMeioHeader}>
                  <View style={styles.fechamentoMeioTitleRow}>
                    <AppIcon name="meios-pagamento" size={16} color={colors.primary} accent={colors.accent} />
                    <Text style={[styles.fechamentoMeioName, { color: colors.text }]}>
                      {item.meioNome}
                    </Text>
                  </View>
                  <Text style={[styles.fechamentoMeioCount, { color: colors.textSecondary }]}>
                    {item.totalLancamentos} mov.
                  </Text>
                </View>

                <View style={[styles.fechamentoMeioValuesRow, { borderTopColor: colors.border }]}>
                  <View>
                    <Text style={[styles.fechamentoMiniLabel, { color: colors.textSecondary }]}>
                      Entradas
                    </Text>
                    <Text style={[styles.fechamentoMiniVal, TabularNums, { color: colors.success }]}>
                      {formatCentavosToBRL(item.totalEntradasCentavos)}
                    </Text>
                  </View>

                  <View>
                    <Text style={[styles.fechamentoMiniLabel, { color: colors.textSecondary }]}>
                      Saídas
                    </Text>
                    <Text style={[styles.fechamentoMiniVal, TabularNums, { color: colors.danger }]}>
                      {formatCentavosToBRL(item.totalSaidasCentavos)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.fechamentoMiniLabel, { color: colors.textSecondary }]}>
                      Saldo
                    </Text>
                    <Text
                      style={[
                        styles.fechamentoMiniVal,
                        TabularNums,
                        {
                          color: item.saldoLiquidoCentavos >= 0 ? colors.text : colors.danger,
                          fontWeight: '800',
                        },
                      ]}
                    >
                      {formatCentavosToBRL(item.saldoLiquidoCentavos)}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={[styles.modalActions, { gap: 10 }]}>
          <AppButton
            title="Baixar PDF"
            onPress={gerarPdfFechamento}
            loading={gerandoPdf}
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
            onPress={compartilharFechamento}
            variant="outline"
            size="md"
            icon={<Share2 size={15} color={colors.primary} />}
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
  financeNavRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  financeNavActive: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    gap: 6,
  },
  financeNavActiveText: {
    fontSize: 12,
    fontWeight: '800',
  },
  financeNavWrap: {
    flex: 1,
  },
  financeNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: Radius.pill,
    borderWidth: 1,
    gap: 6,
  },
  financeNavText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 12,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  saldoValue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  fechamentoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  fechamentoBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  inOutCol: {
    flex: 1,
  },
  inOutDivider: {
    width: 1,
    height: 26,
    marginHorizontal: 12,
  },
  inOutLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  inOutValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    marginBottom: 10,
    gap: 10,
  },
  filterHalf: {
    flex: 1,
    minWidth: '45%',
  },
  filterExpanded: {
    width: '100%',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 8,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 13,
  },
  transIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transInfo: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 8,
  },
  transDesc: {
    fontSize: 14,
    fontWeight: '600',
  },
  transDate: {
    fontSize: 12,
    marginTop: 2,
  },
  transAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  transRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  transDeleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  modalActions: {
    marginTop: 8,
    gap: 8,
  },
  fechamentoHero: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  fechamentoHeroLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  fechamentoHeroValue: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginBottom: 12,
  },
  fechamentoSubRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fechamentoSubItem: {
    alignItems: 'center',
  },
  fechamentoSubLabel: {
    fontSize: 11,
  },
  fechamentoSubValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  fechamentoSubDivider: {
    width: 1,
    height: 24,
  },
  fechamentoSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  fechamentoEmpty: {
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 16,
  },
  fechamentoMeiosList: {
    gap: 8,
    marginBottom: 14,
  },
  fechamentoMeioCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
  },
  fechamentoMeioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  fechamentoMeioTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fechamentoMeioName: {
    fontSize: 14,
    fontWeight: '700',
  },
  fechamentoMeioCount: {
    fontSize: 12,
  },
  fechamentoMeioValuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fechamentoMiniLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  fechamentoMiniVal: {
    fontSize: 13,
    fontWeight: '700',
  },
});
