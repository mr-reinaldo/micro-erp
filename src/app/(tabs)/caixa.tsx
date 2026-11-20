import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Plus,
  Minus,
  X,
  CheckCircle2,
  DollarSign,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { LancamentoCaixa, MeioPagamento } from '@/database/types';
import type { TipoCaixaEnum, OrigemCaixaEnum } from '@/repositories/caixa.repository';
import { formatCentavosToBRL, parseBRLToCentavos } from '@/utils/currency';
import { formatDateBR } from '@/utils/date';
import { SelectInput } from '@/components/ui/select-input';
import { Colors } from '@/constants/theme';

type FiltroTipo = 'TODOS' | 'ENTRADA' | 'SAIDA';

export default function CaixaScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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

  // Modal Novo Lançamento
  const [modalAberto, setModalAberto] = useState(false);
  const [tipoLancamento, setTipoLancamento] = useState<TipoCaixaEnum>('ENTRADA');
  const [origemLancamento, setOrigemLancamento] = useState<OrigemCaixaEnum>('APORTE');
  const [descricao, setDescricao] = useState('');
  const [valorStr, setValorStr] = useState('');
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
    setValorStr('');
    setModalAberto(true);
  };

  const salvarLancamento = async () => {
    if (!descricao.trim()) {
      Alert.alert('Validação', 'Por favor, informe uma descrição para o lançamento.');
      return;
    }

    const valorCentavos = parseBRLToCentavos(valorStr);
    if (valorCentavos <= 0) {
      Alert.alert('Validação', 'Por favor, informe um valor válido maior que zero.');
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

      Alert.alert('Sucesso', 'Lançamento registrado com sucesso!');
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
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Resumo do Caixa */}
      <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Saldo em Caixa</Text>
            <Text
              style={[
                styles.saldoValue,
                { color: resumo.saldoLiquidoCentavos >= 0 ? colors.primary : colors.danger },
              ]}>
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
              <Text style={[styles.indicatorValue, { color: colors.success }]}>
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
              <Text style={[styles.indicatorValue, { color: colors.danger }]}>
                {formatCentavosToBRL(resumo.totalSaidasCentavos)}
              </Text>
            </View>
          </View>
        </View>

        {/* Botões Rápidos de Lançamento */}
        <View style={styles.quickActionRow}>
          <TouchableOpacity
            style={[styles.quickActionBtn, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}
            onPress={() => abrirModal('ENTRADA', 'APORTE')}>
            <Plus size={16} color="#16A34A" />
            <Text style={[styles.quickActionBtnText, { color: '#16A34A' }]}>+ Suprimento</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickActionBtn, { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' }]}
            onPress={() => abrirModal('SAIDA', 'SANGRIA')}>
            <Minus size={16} color="#DC2626" />
            <Text style={[styles.quickActionBtnText, { color: '#DC2626' }]}>- Sangria</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickActionBtn, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}
            onPress={() => abrirModal('SAIDA', 'DESPESA_AVULSA')}>
            <DollarSign size={16} color={colors.text} />
            <Text style={[styles.quickActionBtnText, { color: colors.text }]}>Despesa</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Cabeçalho do Extrato + Filtros */}
      <View style={styles.extratoHeader}>
        <Text style={[styles.listTitle, { color: colors.text }]}>Extrato Cronológico</Text>

        <View style={styles.filterGroup}>
          <TouchableOpacity
            style={[
              styles.filterPill,
              filtro === 'TODOS'
                ? { backgroundColor: colors.primary }
                : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
            onPress={() => setFiltro('TODOS')}>
            <Text
              style={[
                styles.filterPillText,
                { color: filtro === 'TODOS' ? '#FFF' : colors.textSecondary },
              ]}>
              Todos
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterPill,
              filtro === 'ENTRADA'
                ? { backgroundColor: colors.success }
                : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
            onPress={() => setFiltro('ENTRADA')}>
            <Text
              style={[
                styles.filterPillText,
                { color: filtro === 'ENTRADA' ? '#FFF' : colors.textSecondary },
              ]}>
              Entradas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterPill,
              filtro === 'SAIDA'
                ? { backgroundColor: colors.danger }
                : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
            onPress={() => setFiltro('SAIDA')}>
            <Text
              style={[
                styles.filterPillText,
                { color: filtro === 'SAIDA' ? '#FFF' : colors.textSecondary },
              ]}>
              Saídas
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Lista de Lançamentos */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : lancamentos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Wallet size={40} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Nenhuma movimentação registrada no caixa.
          </Text>
          <TouchableOpacity
            style={[styles.emptyActionBtn, { backgroundColor: colors.primary }]}
            onPress={() => abrirModal('ENTRADA', 'APORTE')}>
            <Plus size={16} color="#FFF" />
            <Text style={styles.emptyActionBtnText}>Fazer Suprimento Inicial</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={lancamentos}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isEntrada = item.tipo === 'ENTRADA';
            return (
              <View style={[styles.transactionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View
                  style={[
                    styles.transIcon,
                    { backgroundColor: isEntrada ? '#DCFCE7' : '#FEE2E2' },
                  ]}>
                  {isEntrada ? (
                    <ArrowDownLeft size={18} color="#16A34A" />
                  ) : (
                    <ArrowUpRight size={18} color="#DC2626" />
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
                  ]}>
                  {isEntrada ? '+' : '-'} {formatCentavosToBRL(item.valorLiquidoCentavos)}
                </Text>
              </View>
            );
          }}
        />
      )}

      {/* Modal Novo Lançamento Manual */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalAberto}
        onRequestClose={() => setModalAberto(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setModalAberto(false)}
          />

          <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
            {/* Cabeçalho */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Novo Lançamento no Caixa</Text>
              <TouchableOpacity
                onPress={() => setModalAberto(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {/* Seletor Tipo: Entrada vs Saída */}
              <View style={styles.typeSegment}>
                <TouchableOpacity
                  style={[
                    styles.typeSegmentBtn,
                    tipoLancamento === 'ENTRADA' && { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
                  ]}
                  onPress={() => {
                    setTipoLancamento('ENTRADA');
                    setOrigemLancamento('APORTE');
                  }}>
                  <ArrowDownLeft size={16} color={tipoLancamento === 'ENTRADA' ? '#16A34A' : colors.textSecondary} />
                  <Text
                    style={[
                      styles.typeSegmentText,
                      { color: tipoLancamento === 'ENTRADA' ? '#16A34A' : colors.textSecondary },
                    ]}>
                    Entrada (+)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.typeSegmentBtn,
                    tipoLancamento === 'SAIDA' && { backgroundColor: '#FEE2E2', borderColor: '#DC2626' },
                  ]}
                  onPress={() => {
                    setTipoLancamento('SAIDA');
                    setOrigemLancamento('SANGRIA');
                  }}>
                  <ArrowUpRight size={16} color={tipoLancamento === 'SAIDA' ? '#DC2626' : colors.textSecondary} />
                  <Text
                    style={[
                      styles.typeSegmentText,
                      { color: tipoLancamento === 'SAIDA' ? '#DC2626' : colors.textSecondary },
                    ]}>
                    Saída (-)
                  </Text>
                </TouchableOpacity>
              </View>

              <SelectInput
                label="Motivo / Categoria"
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

              {/* Descrição */}
              <Text style={[styles.inputLabel, { color: colors.text }]}>Descrição *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder={
                  tipoLancamento === 'ENTRADA'
                    ? 'Ex: Troco inicial da manhã'
                    : 'Ex: Retirada para depósito no banco'
                }
                placeholderTextColor={colors.textSecondary}
                value={descricao}
                onChangeText={setDescricao}
                returnKeyType="next"
              />

              {/* Valor */}
              <Text style={[styles.inputLabel, { color: colors.text }]}>Valor (R$) *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="0,00"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={valorStr}
                onChangeText={setValorStr}
                returnKeyType="done"
              />

              {/* Meio de Pagamento */}
              {meiosPagamento.length > 0 && (
                <SelectInput
                  label="Forma / Conta de Pagamento"
                  value={meioPagamentoId}
                  options={meiosPagamento.map((meio) => ({
                    label: meio.nome,
                    value: meio.id,
                    subtitle: `Taxa: ${(meio.taxaPercentualBps / 100).toFixed(2)}%`,
                  }))}
                  onSelect={(val) => setMeioPagamentoId(Number(val))}
                />
              )}

              {/* Botão Salvar */}
              <TouchableOpacity
                style={[
                  styles.salvarBtn,
                  { backgroundColor: tipoLancamento === 'ENTRADA' ? colors.success : colors.danger },
                  salvando && { opacity: 0.7 },
                ]}
                disabled={salvando}
                onPress={salvarLancamento}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFF" />
                    <Text style={styles.salvarBtnText}>Confirmar Lançamento</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  summaryCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  summaryRow: {
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  saldoValue: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 4,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  indicatorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  indicatorIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicatorLabel: {
    fontSize: 12,
  },
  indicatorValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  quickActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  extratoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  filterGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  transIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  transInfo: {
    flex: 1,
    marginRight: 8,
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
    fontWeight: '800',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    marginTop: 4,
  },
  emptyActionBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  modalScroll: {
    paddingHorizontal: 18,
    paddingTop: 14,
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
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: 'rgba(0,0,0,0.03)',
    gap: 6,
  },
  typeSegmentText: {
    fontSize: 14,
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 6,
  },
  origemRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  origemChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  origemChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    marginBottom: 12,
  },
  meioScroll: {
    gap: 8,
    paddingVertical: 4,
    marginBottom: 16,
  },
  meioChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  meioChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  salvarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 12,
    gap: 6,
  },
  salvarBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
