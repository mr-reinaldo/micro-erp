import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  useColorScheme,
  Alert,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  CreditCard,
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
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { LoadingState } from '@/components/ui/loading-state';
import { PercentInput } from '@/components/ui/masked-inputs';

export default function PagamentosScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [meios, setMeios] = useState<MeioPagamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal
  const [modalAberto, setModalAberto] = useState(false);
  const [meioEditando, setMeioEditando] = useState<MeioPagamento | null>(null);
  const [taxaBps, setTaxaBps] = useState(0);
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
    setTaxaBps(meio.taxaPercentualBps);
    setPrazoDiasStr(String(meio.prazoRecebimentoDias));
    setAtivo(meio.ativo);
    setModalAberto(true);
  };

  const salvarTaxas = async () => {
    if (!meioEditando) return;

    try {
      setSalvando(true);
      const repo = new MeioPagamentoRepository(db);
      const prazoDias = parseInt(prazoDiasStr, 10) || 0;

      await repo.atualizar(meioEditando.id, {
        taxaPercentualBps: taxaBps,
        prazoRecebimentoDias: prazoDias,
        ativo,
      });

      Alert.alert('Sucesso', `Configurações de "${meioEditando.nome}" salvas com sucesso!`);
      setModalAberto(false);
      carregarMeios();
    } catch (err: any) {
      Alert.alert('Erro ao salvar taxas', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const getIcon = (tipo: string) => {
    switch (tipo) {
      case 'DINHEIRO':
        return <Banknote size={20} color={colors.primary} strokeWidth={2} />;
      case 'PIX':
        return <QrCode size={20} color={colors.primary} strokeWidth={2} />;
      case 'FIADO':
        return <CalendarClock size={20} color={colors.primary} strokeWidth={2} />;
      default:
        return <CreditCard size={20} color={colors.primary} strokeWidth={2} />;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 4 }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.backgroundElement }]}
          activeOpacity={0.7}
          onPress={() => router.back()}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Formas de Pagamento</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Taxas de maquininha e liquidação
          </Text>
        </View>
      </View>

      {/* Lista */}
      {loading ? (
        <LoadingState message="Carregando formas de pagamento..." />
      ) : (
        <FlatList
          data={meios}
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
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
                !item.ativo && { opacity: 0.6 },
                Shadows.card,
              ]}
            >
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { backgroundColor: colors.backgroundElement }]}>
                  {getIcon(item.tipo)}
                </View>

                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{item.nome}</Text>
                  <Text style={[styles.cardStatus, { color: item.ativo ? '#16A34A' : colors.textSecondary }]}>
                    {item.ativo ? 'Disponível no PDV' : 'Desativado'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.editBtn, { backgroundColor: colors.backgroundElement }]}
                  activeOpacity={0.7}
                  onPress={() => abrirModalEditar(item)}
                >
                  <Edit2 size={16} color={colors.primary} />
                </TouchableOpacity>
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              <View style={styles.cardBottom}>
                <View style={styles.taxaItem}>
                  <Percent size={13} color={colors.textSecondary} />
                  <Text style={[styles.taxaLabel, { color: colors.textSecondary }]}>Taxa:</Text>
                  <Text style={[styles.taxaValue, { color: colors.text }]}>
                    {formatBpsToPercentual(item.taxaPercentualBps)}
                  </Text>
                </View>

                <View style={styles.taxaItem}>
                  <Calendar size={13} color={colors.textSecondary} />
                  <Text style={[styles.taxaLabel, { color: colors.textSecondary }]}>Prazo:</Text>
                  <Text style={[styles.taxaValue, { color: colors.text }]}>
                    D+{item.prazoRecebimentoDias}
                  </Text>
                </View>
              </View>
            </View>
          )}
        />
      )}

      {/* Modal Editar Taxas com AppModal para respeitar os botões do Android */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={meioEditando ? `Configurar ${meioEditando.nome}` : 'Configurar Pagamento'}
        subtitle="Ajuste de taxas e prazo de liquidação"
      >
        <PercentInput
          label="Taxa da Maquininha / Operadora (%)"
          taxaBps={taxaBps}
          onChangeTaxaBps={setTaxaBps}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Prazo de Liquidação (Dias - D+X)</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="0"
          placeholderTextColor={colors.textSecondary}
          value={prazoDiasStr}
          onChangeText={setPrazoDiasStr}
          keyboardType="numeric"
        />

        <View style={[styles.toggleRow, { backgroundColor: colors.backgroundElement }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.toggleTitle, { color: colors.text }]}>Meio Ativo no Caixa</Text>
            <Text style={[styles.toggleDesc, { color: colors.textSecondary }]}>
              Habilita este meio para seleção rápida no checkout do PDV.
            </Text>
          </View>
          <Switch
            value={ativo}
            onValueChange={setAtivo}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={styles.modalActions}>
          <AppButton
            title="Salvar Configurações"
            onPress={salvarTaxas}
            loading={salvando}
            variant="primary"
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleBox: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardStatus: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 10,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  taxaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  taxaLabel: {
    fontSize: 12,
  },
  taxaValue: {
    fontSize: 13,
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  toggleDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  modalActions: {
    marginTop: 4,
  },
});
