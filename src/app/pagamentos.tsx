import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  CreditCard,
  X,
  CheckCircle2,
  Percent,
  Calendar,
  Banknote,
  QrCode,
  CalendarClock,
  Edit2,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { MeioPagamento } from '@/database/types';
import { formatBpsToPercentual } from '@/utils/currency';
import { Colors } from '@/constants/theme';

export default function PagamentosScreen() {
  const db = useDatabase();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [meios, setMeios] = useState<MeioPagamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal
  const [modalAberto, setModalAberto] = useState(false);
  const [meioEditando, setMeioEditando] = useState<MeioPagamento | null>(null);
  const [taxaBpsStr, setTaxaBpsStr] = useState('');
  const [prazoDiasStr, setPrazoDiasStr] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregarMeios = useCallback(async () => {
    try {
      const repo = new MeioPagamentoRepository(db);
      const lista = await repo.listar(false);
      setMeios(lista);
    } catch (err) {
      console.error('[Pagamentos] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db]);

  React.useEffect(() => {
    carregarMeios();
  }, [carregarMeios]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarMeios();
  };

  const abrirModalEditar = (meio: MeioPagamento) => {
    setMeioEditando(meio);
    setTaxaBpsStr((meio.taxaPercentualBps / 100).toFixed(2).replace('.', ','));
    setPrazoDiasStr(String(meio.prazoRecebimentoDias));
    setAtivo(meio.ativo);
    setModalAberto(true);
  };

  const salvarTaxas = async () => {
    if (!meioEditando) return;

    try {
      setSalvando(true);
      const repo = new MeioPagamentoRepository(db);

      const taxaFloat = parseFloat(taxaBpsStr.replace(',', '.')) || 0;
      const taxaBps = Math.round(taxaFloat * 100);
      const prazoDias = parseInt(prazoDiasStr, 10) || 0;

      await repo.atualizar(meioEditando.id, {
        taxaPercentualBps: taxaBps,
        prazoRecebimentoDias: prazoDias,
        ativo: ativo,
      });

      Alert.alert('Sucesso', 'Configuração de pagamento atualizada!');
      setModalAberto(false);
      carregarMeios();
    } catch (err: any) {
      Alert.alert('Erro ao atualizar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const getIcon = (tipo: string) => {
    switch (tipo) {
      case 'DINHEIRO':
        return <Banknote size={20} color="#16A34A" />;
      case 'PIX':
        return <QrCode size={20} color="#0D9488" />;
      case 'DEBITO':
      case 'CREDITO':
        return <CreditCard size={20} color="#2563EB" />;
      case 'FIADO':
        return <CalendarClock size={20} color="#EA580C" />;
      default:
        return <CreditCard size={20} color={colors.textSecondary} />;
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        },
      ]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.backgroundElement }]}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Formas de Pagamento</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Taxas de maquininha e prazos de liquidação
          </Text>
        </View>
      </View>

      {/* Lista de Meios de Pagamento */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={meios}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
                !item.ativo && { opacity: 0.6 },
              ]}
              activeOpacity={0.7}
              onPress={() => abrirModalEditar(item)}>
              <View style={styles.cardTop}>
                <View style={styles.iconAndName}>
                  <View style={[styles.iconCircle, { backgroundColor: colors.backgroundElement }]}>
                    {getIcon(item.tipo)}
                  </View>
                  <View>
                    <Text style={[styles.cardName, { color: colors.text }]}>{item.nome}</Text>
                    <Text style={[styles.cardType, { color: colors.textSecondary }]}>
                      {item.tipo}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: item.ativo ? '#DCFCE7' : '#FEE2E2' },
                  ]}>
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: item.ativo ? '#16A34A' : '#DC2626' },
                    ]}>
                    {item.ativo ? 'Ativo' : 'Inativo'}
                  </Text>
                </View>
              </View>

              <View style={[styles.metricsRow, { borderTopColor: colors.border }]}>
                <View style={styles.metricItem}>
                  <Percent size={14} color={colors.textSecondary} />
                  <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Taxa:</Text>
                  <Text style={[styles.metricValue, { color: colors.text }]}>
                    {formatBpsToPercentual(item.taxaPercentualBps)}
                  </Text>
                </View>

                <View style={styles.metricItem}>
                  <Calendar size={14} color={colors.textSecondary} />
                  <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
                    Liquidação:
                  </Text>
                  <Text style={[styles.metricValue, { color: colors.text }]}>
                    {item.prazoRecebimentoDias === 0
                      ? 'D+0 (Na hora)'
                      : `D+${item.prazoRecebimentoDias} dias`}
                  </Text>
                </View>

                <View style={styles.editAction}>
                  <Edit2 size={15} color={colors.primary} />
                  <Text style={[styles.editText, { color: colors.primary }]}>Editar</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Modal Editar */}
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
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Editar {meioEditando?.nome}
              </Text>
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
              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Taxa Percentual da Maquininha (%)
              </Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: 1,99"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={taxaBpsStr}
                onChangeText={setTaxaBpsStr}
                returnKeyType="next"
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>
                Prazo de Recebimento (dias após a venda)
              </Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="0 (na hora), 1 (D+1), 30 (D+30)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={prazoDiasStr}
                onChangeText={setPrazoDiasStr}
                returnKeyType="done"
              />

              {/* Ativar/Desativar */}
              <View style={[styles.switchRow, { borderColor: colors.border }]}>
                <View>
                  <Text style={[styles.switchTitle, { color: colors.text }]}>Habilitar no PDV</Text>
                  <Text style={[styles.switchSub, { color: colors.textSecondary }]}>
                    Disponível como opção de recebimento no balcão
                  </Text>
                </View>
                <Switch
                  value={ativo}
                  onValueChange={setAtivo}
                  thumbColor={ativo ? colors.primary : '#ccc'}
                />
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                disabled={salvando}
                onPress={salvarTaxas}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFF" />
                    <Text style={styles.submitBtnText}>Salvar Alterações</Text>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconAndName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardName: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardType: {
    fontSize: 12,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricLabel: {
    fontSize: 12,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  editAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  editText: {
    fontSize: 12,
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
    maxHeight: '85%',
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
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 11,
    marginTop: 2,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 16,
    gap: 6,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
