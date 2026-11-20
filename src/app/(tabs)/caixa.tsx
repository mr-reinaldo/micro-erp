import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  useColorScheme,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Minus,
  DollarSign,
  ReceiptText,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { LancamentoCaixa, MeioPagamento } from '@/database/types';
import type { TipoCaixaEnum, OrigemCaixaEnum } from '@/repositories/caixa.repository';
import { formatCentavosToBRL } from '@/utils/currency';
import { formatDateBR } from '@/utils/date';
import { SelectInput } from '@/components/ui/select-input';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { CurrencyInput } from '@/components/ui/masked-inputs';

type FiltroTipo = 'TODOS' | 'ENTRADA' | 'SAIDA';

export default function CaixaScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [lancamentos, setLancamentos] = useState<LancamentoCaixa[]>([]);
  const [meiosPagamento, setMeiosPagamento] = useState<MeioPagamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtro, setFiltro] = useState<FiltroTipo>('TODOS');
  const [resumo, setResumo] = useState({
    totalEntradasCentavos: 0,
    totalSaidasCentavos: 0,
    saldoLiquidoCentavos: 0,
  });

  // Modal Novo Lançamento Manual (estritamente em centavos)
  const [modalAberto, setModalAberto] = useState(false);
  const [tipoLancamento, setTipoLancamento] = useState<TipoCaixaEnum>('ENTRADA');
  const [origemLancamento, setOrigemLancamento] = useState<OrigemCaixaEnum>('APORTE');
  const [descricao, setDescricao] = useState('');
  const [valorCentavos, setValorCentavos] = useState(0);
  const [meioPagamentoId, setMeioPagamentoId] = useState<number | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

  const carregarDados = useCallback(async () => {
    try {
      const caixaRepo = new CaixaRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [lista, dadosResumo, listaMeios] = await Promise.all([
        caixaRepo.listar({
          limit: 100,
          tipo: filtro === 'TODOS' ? undefined : filtro,
        }),
        caixaRepo.obterResumoPeriodo(),
        meioRepo.listar(true),
      ]);

      setLancamentos(lista);
      setResumo(dadosResumo);
      setMeiosPagamento(listaMeios);

      if (listaMeios.length > 0 && !meioPagamentoId) {
        setMeioPagamentoId(listaMeios[0].id);
      }
    } catch (err) {
      console.error('[Caixa] Erro ao carregar lançamentos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtro, meioPagamentoId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados])
  );

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const abrirModal = (tipo: TipoCaixaEnum, origem: OrigemCaixaEnum) => {
    setTipoLancamento(tipo);
    setOrigemLancamento(origem);
    setDescricao('');
    setValorCentavos(0);
    setModalAberto(true);
  };

  const salvarLancamento = async () => {
    if (!descricao.trim()) {
      Alert.alert('Validação', 'Por favor, informe uma descrição para o lançamento.');
      return;
    }

    if (valorCentavos <= 0) {
      Alert.alert('Validação', 'Por favor, informe um valor maior que zero.');
      return;
    }

    if (!meioPagamentoId) {
      Alert.alert('Validação', 'Por favor, selecione uma forma / conta de pagamento.');
      return;
    }

    try {
      setSalvando(true);
      const caixaRepo = new CaixaRepository(db);

      await caixaRepo.registrar({
        tipo: tipoLancamento,
        origem: origemLancamento,
        descricao: descricao.trim(),
        valorBrutoCentavos: valorCentavos,
        valorLiquidoCentavos: valorCentavos,
        meioPagamentoId: meioPagamentoId,
      });

      setModalAberto(false);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao registrar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const getOrigemLabel = (origem: string) => {
    switch (origem) {
      case 'VENDA_AVISTA':
        return 'Venda PDV';
      case 'APORTE':
        return 'Suprimento';
      case 'SANGRIA':
        return 'Sangria';
      case 'DESPESA_AVULSA':
        return 'Despesa';
      case 'PAGAMENTO_CONTA':
        return 'Pagamento Conta';
      case 'RECEBIMENTO_FIADO':
        return 'Receb. Fiado';
      default:
        return origem.replace('_', ' ');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 4 }]}>
      {/* Resumo do Caixa */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.card, borderColor: colors.border },
          Shadows.card,
        ]}
      >
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Saldo em Caixa</Text>
            <Text
              style={[
                styles.saldoValue,
                { color: resumo.saldoLiquidoCentavos >= 0 ? colors.primary : colors.danger },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCentavosToBRL(resumo.saldoLiquidoCentavos)}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.indicatorsRow}>
          <View style={styles.indicator}>
            <View style={[styles.indicatorIcon, { backgroundColor: '#DCFCE7' }]}>
              <ArrowDownLeft size={16} color="#16A34A" />
            </View>
            <View>
              <Text style={[styles.indicatorLabel, { color: colors.textSecondary }]}>Entradas</Text>
              <Text style={[styles.indicatorValue, { color: colors.success }]} numberOfLines={1}>
                {formatCentavosToBRL(resumo.totalEntradasCentavos)}
              </Text>
            </View>
          </View>

          <View style={styles.indicator}>
            <View style={[styles.indicatorIcon, { backgroundColor: '#FEE2E2' }]}>
              <ArrowUpRight size={16} color="#DC2626" />
            </View>
            <View>
              <Text style={[styles.indicatorLabel, { color: colors.textSecondary }]}>Saídas</Text>
              <Text style={[styles.indicatorValue, { color: colors.danger }]} numberOfLines={1}>
                {formatCentavosToBRL(resumo.totalSaidasCentavos)}
              </Text>
            </View>
          </View>
        </View>

        {/* Botões de Ação do Caixa (Suprimento, Sangria, Despesa) */}
        <View style={styles.actionButtonsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}
            activeOpacity={0.7}
            onPress={() => abrirModal('ENTRADA', 'APORTE')}
          >
            <Plus size={15} color="#16A34A" strokeWidth={2.5} />
            <Text style={[styles.actionBtnText, { color: '#15803D' }]}>Suprimento</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' }]}
            activeOpacity={0.7}
            onPress={() => abrirModal('SAIDA', 'SANGRIA')}
          >
            <Minus size={15} color="#DC2626" strokeWidth={2.5} />
            <Text style={[styles.actionBtnText, { color: '#B91C1C' }]}>Sangria</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}
            activeOpacity={0.7}
            onPress={() => abrirModal('SAIDA', 'DESPESA_AVULSA')}
          >
            <DollarSign size={15} color={colors.text} strokeWidth={2.5} />
            <Text style={[styles.actionBtnText, { color: colors.text }]}>Despesa</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filtro do Extrato */}
      <View style={styles.filterSection}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Extrato Cronológico</Text>
        <View style={styles.filterRow}>
          {(['TODOS', 'ENTRADA', 'SAIDA'] as FiltroTipo[]).map((tipo) => {
            const ativo = filtro === tipo;
            return (
              <TouchableOpacity
                key={tipo}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: ativo ? colors.primary : colors.card,
                    borderColor: ativo ? colors.primary : colors.border,
                  },
                ]}
                activeOpacity={0.7}
                onPress={() => setFiltro(tipo)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: ativo ? '#FFFFFF' : colors.textSecondary,
                      fontWeight: ativo ? '700' : '500',
                    },
                  ]}
                >
                  {tipo === 'TODOS' ? 'Todos' : tipo === 'ENTRADA' ? 'Entradas' : 'Saídas'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Lista do Extrato / Empty State sem botão duplicado */}
      {loading ? (
        <LoadingState message="Carregando livro-caixa..." />
      ) : lancamentos.length === 0 ? (
        <EmptyState
          icon={<ReceiptText size={34} color={colors.primary} />}
          title="Nenhuma movimentação"
          description="Os lançamentos manuais e vendas do PDV serão listados cronologicamente aqui."
        />
      ) : (
        <FlatList
          data={lancamentos}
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
                    { backgroundColor: isEntrada ? '#DCFCE7' : '#FEE2E2' },
                  ]}
                >
                  {isEntrada ? (
                    <ArrowDownLeft size={18} color="#16A34A" strokeWidth={2.2} />
                  ) : (
                    <ArrowUpRight size={18} color="#DC2626" strokeWidth={2.2} />
                  )}
                </View>

                <View style={styles.transInfo}>
                  <Text style={[styles.transDesc, { color: colors.text }]} numberOfLines={1}>
                    {item.descricao}
                  </Text>
                  <Text style={[styles.transDate, { color: colors.textSecondary }]}>
                    {formatDateBR(item.dataLancamento)} • {getOrigemLabel(item.origem)}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.transAmount,
                    { color: isEntrada ? colors.success : colors.danger },
                  ]}
                  numberOfLines={1}
                >
                  {isEntrada ? '+' : '-'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                </Text>
              </View>
            );
          }}
        />
      )}

      {/* Modal Novo Lançamento Manual (usando AppModal para respeitar os botões do Android) */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title="Novo Lançamento no Caixa"
        subtitle="Movimentação financeira manual do balcão"
      >
        {/* Seletor Tipo: Entrada vs Saída */}
        <View style={styles.typeSegment}>
          <TouchableOpacity
            style={[
              styles.typeSegmentBtn,
              tipoLancamento === 'ENTRADA' && {
                backgroundColor: '#DCFCE7',
                borderColor: '#16A34A',
              },
            ]}
            activeOpacity={0.7}
            onPress={() => {
              setTipoLancamento('ENTRADA');
              setOrigemLancamento('APORTE');
            }}
          >
            <ArrowDownLeft
              size={16}
              color={tipoLancamento === 'ENTRADA' ? '#16A34A' : colors.textSecondary}
              strokeWidth={2.2}
            />
            <Text
              style={[
                styles.typeSegmentText,
                { color: tipoLancamento === 'ENTRADA' ? '#16A34A' : colors.textSecondary },
              ]}
            >
              Entrada (+)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeSegmentBtn,
              tipoLancamento === 'SAIDA' && {
                backgroundColor: '#FEE2E2',
                borderColor: '#DC2626',
              },
            ]}
            activeOpacity={0.7}
            onPress={() => {
              setTipoLancamento('SAIDA');
              setOrigemLancamento('SANGRIA');
            }}
          >
            <ArrowUpRight
              size={16}
              color={tipoLancamento === 'SAIDA' ? '#DC2626' : colors.textSecondary}
              strokeWidth={2.2}
            />
            <Text
              style={[
                styles.typeSegmentText,
                { color: tipoLancamento === 'SAIDA' ? '#DC2626' : colors.textSecondary },
              ]}
            >
              Saída (-)
            </Text>
          </TouchableOpacity>
        </View>

        <SelectInput
          label="Motivo / Operação"
          value={origemLancamento}
          options={
            tipoLancamento === 'ENTRADA'
              ? [
                  { label: 'Suprimento de Caixa (Troco Inicial / Aporte)', value: 'APORTE' },
                  { label: 'Recebimento de Fiado (Baixa de Parcela)', value: 'RECEBIMENTO_FIADO' },
                ]
              : [
                  { label: 'Sangria de Caixa (Retirada de Dinheiro)', value: 'SANGRIA' },
                  { label: 'Despesa Operacional / Avulsa', value: 'DESPESA_AVULSA' },
                  { label: 'Pagamento de Conta / Fornecedor', value: 'PAGAMENTO_CONTA' },
                ]
          }
          onSelect={(val) => setOrigemLancamento(val as OrigemCaixaEnum)}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Descrição do Lançamento *</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder={
            tipoLancamento === 'ENTRADA'
              ? 'Ex: Troco inicial para abertura'
              : 'Ex: Pagamento de material de limpeza'
          }
          placeholderTextColor={colors.textSecondary}
          value={descricao}
          onChangeText={setDescricao}
        />

        <CurrencyInput
          label="Valor do Lançamento"
          required
          centavos={valorCentavos}
          onChangeCentavos={setValorCentavos}
        />

        {meiosPagamento.length > 0 ? (
          <SelectInput
            label="Forma / Meio de Pagamento"
            value={meioPagamentoId}
            options={meiosPagamento.map((meio) => ({
              label: meio.nome,
              value: meio.id,
              subtitle: `Taxa: ${(meio.taxaPercentualBps / 100).toFixed(2)}%`,
            }))}
            onSelect={(val) => setMeioPagamentoId(Number(val))}
          />
        ) : null}

        <View style={styles.modalActions}>
          <AppButton
            title="Confirmar Lançamento"
            onPress={salvarLancamento}
            loading={salvando}
            variant={tipoLancamento === 'ENTRADA' ? 'primary' : 'danger'}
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
  summaryCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
  },
  summaryRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  saldoValue: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  indicatorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  indicatorIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicatorLabel: {
    fontSize: 11,
  },
  indicatorValue: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 1,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterSection: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 10,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  transIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
    fontSize: 15,
    fontWeight: '700',
  },
  typeSegment: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  typeSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  typeSegmentText: {
    fontSize: 14,
    fontWeight: '700',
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
    marginBottom: 14,
  },
  modalActions: {
    marginTop: 14,
  },
});
