import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Linking,
} from 'react-native';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MessageSquare } from 'lucide-react-native';
import { useDatabase } from '@/database';
import {
  ContaReceberRepository,
  type ContaReceberComCliente,
} from '@/repositories/conta-receber.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { MeioPagamento } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR, todayYMD } from '@/utils/date';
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
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { NotificationService } from '@/services/notification.service';

type FiltroStatus = 'ABERTO' | 'PAGO' | 'TODOS';
const PAGE_SIZE = 60;

export default function FiadoScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [contas, setContas] = useState<ContaReceberComCliente[]>([]);
  const [totalEmAbertoCentavos, setTotalEmAbertoCentavos] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busca, setBusca] = useState(q ?? '');
  const [buscaDebounced, setBuscaDebounced] = useState(q ?? '');
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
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
    if (q !== undefined) {
      setBusca(q);
      setBuscaDebounced(q);
    }
  }, [q]);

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

  // Modal de Registro de Baixa Parcial ou Total
  const [modalBaixaAberto, setModalBaixaAberto] = useState(false);
  const [contaSelecionada, setContaSelecionada] = useState<ContaReceberComCliente | null>(null);
  const [valorBaixaCentavos, setValorBaixaCentavos] = useState(0);
  const [meioPagamentoId, setMeioPagamentoId] = useState<number | null>(null);
  const [salvandoBaixa, setSalvandoBaixa] = useState(false);

  const carregarDados = useCallback(async () => {
    try {
      const contaRepo = new ContaReceberRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [meios, rows, resumo] = await Promise.all([
        meioRepo.listar(true),
        contaRepo.listarComCliente({
          filtroGrupo: filtro,
          query: buscaDebounced,
          limit: PAGE_SIZE,
          offset: 0,
        }),
        contaRepo.obterResumoAberto(),
      ]);

      const meiosValidos = meios.filter((m) => m.tipo !== 'FIADO');
      setMeiosPagamento(meiosValidos);
      setContas(rows);
      setTotalEmAbertoCentavos(resumo.totalAbertoCentavos);
      setHasMore(rows.length === PAGE_SIZE);

      if (meiosValidos.length > 0 && meioPagamentoId === null) {
        setMeioPagamentoId(meiosValidos[0].id);
      }
    } catch (err) {
      console.error('[Fiado] Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtro, buscaDebounced, meioPagamentoId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados]),
  );

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const contaRepo = new ContaReceberRepository(db);
      const mais = await contaRepo.listarComCliente({
        filtroGrupo: filtro,
        query: buscaDebounced,
        limit: PAGE_SIZE,
        offset: contas.length,
      });
      setContas((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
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

  const abrirModalBaixa = (conta: ContaReceberComCliente) => {
    const restante = Math.max(0, conta.valorOriginalCentavos - conta.valorPagoCentavos);
    setContaSelecionada(conta);
    setValorBaixaCentavos(restante);
    setModalBaixaAberto(true);
  };

  const confirmarBaixa = async () => {
    if (!contaSelecionada) return;
    if (valorBaixaCentavos <= 0) {
      Alert.alert('Validação', 'Informe um valor maior que zero.');
      return;
    }
    const restante = contaSelecionada.valorOriginalCentavos - contaSelecionada.valorPagoCentavos;
    if (valorBaixaCentavos > restante) {
      Alert.alert(
        'Valor Excedente',
        `O saldo restante desta parcela é de ${formatCentavosToBRL(restante)}.`,
      );
      return;
    }
    if (!meioPagamentoId) {
      Alert.alert('Atenção', 'Escolha como o cliente pagou.');
      return;
    }

    try {
      setSalvandoBaixa(true);
      const contaRepo = new ContaReceberRepository(db);

      await contaRepo.baixarParcela({
        contaId: contaSelecionada.id,
        valorPagoCentavos: valorBaixaCentavos,
        meioPagamentoId,
        observacoes: `Baixa registrada de ${contaSelecionada.clienteNome}`,
      });

      const nomeClienteBaixa = contaSelecionada.clienteNome;
      const valorRecebidoFormatado = formatCentavosToBRL(valorBaixaCentavos);

      setModalBaixaAberto(false);
      setContaSelecionada(null);
      exibirFeedback(`Recebimento de ${valorRecebidoFormatado} (${nomeClienteBaixa}) anotado no Caixa.`);
      carregarDados();
      NotificationService.sincronizarAgendamentosLocais(db).catch(() => {});
    } catch (err: any) {
      Alert.alert('Erro ao registrar baixa', err.message ?? String(err));
    } finally {
      setSalvandoBaixa(false);
    }
  };

  const confirmarCancelamentoParcela = (conta: ContaReceberComCliente) => {
    Alert.alert(
      'Cancelar Parcela',
      `Deseja cancelar o registro desta parcela de ${formatCentavosToBRL(conta.valorOriginalCentavos)} de ${conta.clienteNome}?`,
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Sim, Cancelar',
          style: 'destructive',
          onPress: async () => {
            try {
              const contaRepo = new ContaReceberRepository(db);
              await contaRepo.cancelarParcela(conta.id);
              carregarDados();
            } catch (err: any) {
              Alert.alert('Erro ao cancelar parcela', err.message ?? String(err));
            }
          },
        },
      ],
    );
  };

  const enviarLembreteWhatsApp = (conta: ContaReceberComCliente) => {
    if (!conta.clienteTelefone) {
      Alert.alert('Sem Telefone', 'Este cliente não possui telefone cadastrado.');
      return;
    }

    const telLimpo = conta.clienteTelefone.replace(/\D/g, '');
    const telDestino =
      telLimpo.startsWith('55') && telLimpo.length >= 12 ? telLimpo : `55${telLimpo}`;
    const saldo = formatCentavosToBRL(conta.valorOriginalCentavos - conta.valorPagoCentavos);
    const texto = encodeURIComponent(
      `Olá, ${conta.clienteNome}! Tudo bem? Passando para lembrar da parcela em aberto no valor de ${saldo} com vencimento em ${formatDateBR(conta.dataVencimento)}. Qualquer dúvida estamos à disposição!`,
    );

    const url = `whatsapp://send?phone=${telDestino}&text=${texto}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) {
        Linking.openURL(url);
      } else {
        Linking.openURL(`https://api.whatsapp.com/send?phone=${telDestino}&text=${texto}`);
      }
    });
  };

  const hoje = todayYMD();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Fiado"
        onBack={() => router.back()}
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
            Total a receber
          </Text>
          <Text
            style={[styles.summaryValue, TabularNums, { color: colors.warning }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
          >
            {formatCentavosToBRL(totalEmAbertoCentavos)}
          </Text>
        </View>

        <View style={[styles.summaryIconBox, { backgroundColor: colors.warningSoft }]}>
          <AppIcon name="fiado" size={20} color={colors.warning} accent={colors.accent} />
        </View>
      </View>

      <View style={styles.filterSection}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar cliente..."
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
        <LoadingState message="Carregando sua caderneta..." />
      ) : contas.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="fiado" size={32} color={colors.primary} accent={colors.accent} />}
          title={filtro === 'ABERTO' ? 'Ninguém devendo no momento' : 'Nenhuma anotação encontrada'}
          description="Quando você fechar uma venda como Fiado, o valor aparece automaticamente aqui."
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
            const saldoDevedor = Math.max(0, item.valorOriginalCentavos - item.valorPagoCentavos);
            const isPago = item.status === 'PAGO';
            const isParcial = item.status === 'PARCIAL';
            const isCancelado = item.status === 'CANCELADO';
            const isVencida = !isPago && !isCancelado && item.dataVencimento.slice(0, 10) < hoje;

            const pillStyle = isPago
              ? { bg: colors.successSoft, text: colors.success, label: 'Paga' }
              : isCancelado
              ? { bg: colors.backgroundElement, text: colors.textSecondary, label: 'Cancelada' }
              : isVencida
              ? { bg: colors.dangerSoft, text: colors.danger, label: 'Atrasada' }
              : isParcial
              ? { bg: colors.warningSoft, text: colors.warning, label: 'Pagou parte' }
              : { bg: colors.primarySoft, text: colors.primary, label: 'A receber' };

            return (
              <View
                style={[
                  styles.contaCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.clienteName, { color: colors.text }]} numberOfLines={1}>
                      {item.clienteNome}
                    </Text>
                    <Text style={[styles.contaDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                      Vence {formatDateBR(item.dataVencimento)}
                      {item.valorPagoCentavos > 0 && !isPago
                        ? ` · Pagou ${formatCentavosToBRL(item.valorPagoCentavos)} de ${formatCentavosToBRL(item.valorOriginalCentavos)}`
                        : ''}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.fiadoMainVal,
                        TabularNums,
                        { color: isPago ? colors.success : isVencida ? colors.danger : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {formatCentavosToBRL(isPago ? item.valorOriginalCentavos : saldoDevedor)}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: pillStyle.bg, marginTop: 4 }]}>
                      <Text style={[styles.statusPillText, { color: pillStyle.text }]} numberOfLines={1}>
                        {pillStyle.label}
                      </Text>
                    </View>
                  </View>
                </View>

                {item.valorPagoCentavos > 0 && !isPago && !isCancelado ? (
                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: colors.backgroundElement },
                    ]}
                  >
                    <View
                      style={[
                        styles.progressFill,
                        {
                          backgroundColor: colors.primary,
                          width: `${Math.min(
                            100,
                            Math.round(
                              (item.valorPagoCentavos / Math.max(1, item.valorOriginalCentavos)) * 100,
                            ),
                          )}%`,
                        },
                      ]}
                    />
                  </View>
                ) : null}

                {!isPago && !isCancelado ? (
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={[styles.receiveBtn, { backgroundColor: colors.primary }]}
                      activeOpacity={0.78}
                      onPress={() => abrirModalBaixa(item)}
                    >
                      <AppIcon name="contas-receber" size={14} color={colors.onPrimary} accent={colors.onPrimary} />
                      <Text style={[styles.receiveBtnText, { color: colors.onPrimary }]} numberOfLines={1}>
                        Receber
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.whatsBtn, { backgroundColor: colors.successSoft }]}
                      activeOpacity={0.75}
                      onPress={() => enviarLembreteWhatsApp(item)}
                    >
                      <MessageSquare size={14} color={colors.success} />
                      <Text style={[styles.whatsBtnText, { color: colors.success }]} numberOfLines={1}>
                        WhatsApp
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.cancelIconBtn, { backgroundColor: colors.dangerSoft }]}
                      activeOpacity={0.75}
                      onPress={() => confirmarCancelamentoParcela(item)}
                      accessibilityLabel="Cancelar parcela"
                    >
                      <AppIcon name="fechar" size={14} color={colors.danger} accent={colors.danger} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {/* Modal: Anotar Valor Recebido */}
      <AppModal
        visible={modalBaixaAberto}
        onClose={() => setModalBaixaAberto(false)}
        title="Anotar Recebimento"
        subtitle={contaSelecionada?.clienteNome}
        closeOnBackdrop={false}
      >
        {contaSelecionada ? (
          <View>
            <View
              style={[
                styles.baixaHero,
                { backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.baixaHeroLabel, { color: colors.textSecondary }]}>
                Quanto Falta Receber
              </Text>
              <Text style={[styles.baixaHeroVal, TabularNums, { color: colors.warning }]}>
                {formatCentavosToBRL(
                  contaSelecionada.valorOriginalCentavos - contaSelecionada.valorPagoCentavos,
                )}
              </Text>
            </View>

            <CurrencyInput
              label="Quanto o cliente pagou agora?"
              required
              large
              centavos={valorBaixaCentavos}
              onChangeCentavos={setValorBaixaCentavos}
            />

            <SelectInput
              label="Como o cliente pagou?"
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
              title="Confirmar Recebimento"
              onPress={confirmarBaixa}
              loading={salvandoBaixa}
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
  fiadoMainVal: {
    fontSize: 16,
    fontWeight: '800',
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
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  clienteName: {
    fontSize: 15,
    fontWeight: '800',
  },
  contaDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  valuesBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  metaMiniLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metaMiniVal: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  receiveBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  receiveBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  whatsBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  whatsBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  cancelIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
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
  baixaHero: {
    alignItems: 'center',
    padding: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: 16,
  },
  baixaHeroLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  baixaHeroVal: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 4,
  },
});
