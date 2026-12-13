import React, { useState, useCallback } from 'react';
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
import { useRouter, useFocusEffect } from 'expo-router';
import { useDatabase } from '@/database';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import type { MeioPagamento } from '@/database/types';
import type { TIPO_PAGAMENTO } from '@/database/schema';
import { formatBpsToPercentual } from '@/utils/currency';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { LoadingState } from '@/components/ui/loading-state';
import { PercentInput } from '@/components/ui/masked-inputs';

type TipoMeio = (typeof TIPO_PAGAMENTO)[number];

export default function PagamentosScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [meios, setMeios] = useState<MeioPagamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // CRUD Pleno: Criar, Editar e Excluir meios personalizados
  const [modalAberto, setModalAberto] = useState(false);
  const [meioEditando, setMeioEditando] = useState<MeioPagamento | null>(null);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoMeio>('OUTRO');
  const [taxaBps, setTaxaBps] = useState(0);
  const [prazoDiasStr, setPrazoDiasStr] = useState('0');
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

  useFocusEffect(
    useCallback(() => {
      carregarMeios();
    }, [carregarMeios]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    carregarMeios();
  };

  const abrirModalNovo = () => {
    setMeioEditando(null);
    setNome('');
    setTipo('CREDITO');
    setTaxaBps(0);
    setPrazoDiasStr('1');
    setAtivo(true);
    setModalAberto(true);
  };

  const abrirModalEditar = (meio: MeioPagamento) => {
    setMeioEditando(meio);
    setNome(meio.nome);
    setTipo(meio.tipo as TipoMeio);
    setTaxaBps(meio.taxaPercentualBps);
    setPrazoDiasStr(String(meio.prazoRecebimentoDias));
    setAtivo(meio.ativo);
    setModalAberto(true);
  };

  const salvarMeio = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Informe o nome da forma de pagamento.');
      return;
    }

    try {
      setSalvando(true);
      const repo = new MeioPagamentoRepository(db);
      const prazoDias = Math.max(0, parseInt(prazoDiasStr, 10) || 0);

      if (meioEditando) {
        await repo.atualizar(meioEditando.id, {
          nome: nome.trim(),
          tipo,
          taxaPercentualBps: taxaBps,
          prazoRecebimentoDias: prazoDias,
          ativo,
        });
      } else {
        await repo.criar({
          nome: nome.trim(),
          tipo,
          taxaPercentualBps: taxaBps,
          prazoRecebimentoDias: prazoDias,
          permiteParcelamento: tipo === 'CREDITO' || tipo === 'FIADO',
          ativo,
        });
      }

      setModalAberto(false);
      carregarMeios();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (meio: MeioPagamento) => {
    if (meio.id <= 5) {
      Alert.alert(
        'Forma Básica do App',
        'Dinheiro, Pix, Cartões e Fiado já vêm prontos. Se você não usa algum deles nas suas vendas, toque no lápis e desative a opção "Mostrar na hora de vender".',
      );
      return;
    }

    Alert.alert('Remover Meio de Pagamento', `Deseja remover "${meio.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          try {
            const repo = new MeioPagamentoRepository(db);
            await repo.softDelete(meio.id);
            carregarMeios();
          } catch (err: any) {
            Alert.alert('Erro ao remover', err.message ?? String(err));
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Formas de Pagamento"
        onBack={() => router.back()}
        actionLabel="Nova"
        onAction={abrirModalNovo}
        noBorder
      />

      {loading ? (
        <LoadingState message="Carregando formas de pagamento..." />
      ) : (
        <FlatList
          data={meios}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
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
                <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
                  <AppIcon
                    name={item.tipo === 'FIADO' ? 'fiado' : 'meios-pagamento'}
                    size={20}
                    color={colors.primary}
                    accent={colors.accent}
                  />
                </View>

                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  <Text style={[styles.cardStatus, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.taxaPercentualBps > 0
                      ? `Taxa ${formatBpsToPercentual(item.taxaPercentualBps)}`
                      : 'Sem taxa'}
                    {' · '}
                    {item.tipo === 'FIADO'
                      ? 'Caderneta'
                      : item.prazoRecebimentoDias === 0
                      ? 'Cai na hora'
                      : item.prazoRecebimentoDias === 1
                      ? 'Cai em 1 dia'
                      : `Cai em ${item.prazoRecebimentoDias} dias`}
                    {!item.ativo ? ' · Oculto' : ''}
                  </Text>
                </View>

                <View style={styles.actionsWrap}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.backgroundElement }]}
                    activeOpacity={0.72}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => abrirModalEditar(item)}
                  >
                    <AppIcon name="editar" size={15} color={colors.text} accent={colors.accent} />
                  </TouchableOpacity>

                  {item.id > 5 ? (
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.dangerSoft }]}
                      activeOpacity={0.72}
                      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                      onPress={() => confirmarExclusao(item)}
                    >
                      <AppIcon name="excluir" size={15} color={colors.danger} accent={colors.danger} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </View>
          )}
        />
      )}

      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={meioEditando ? `Ajustar ${meioEditando.nome}` : 'Nova Forma de Pagamento'}
        subtitle="Configure a taxa da sua maquininha para saber quanto sobra limpo"
        closeOnBackdrop={false}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nome *</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Vale Refeição, Link do Cartão..."
          placeholderTextColor={colors.textMuted}
          value={nome}
          onChangeText={setNome}
        />

        <SelectInput
          label="Tipo"
          leftIcon="meios-pagamento"
          value={tipo}
          disabled={!!meioEditando && meioEditando.id <= 5}
          options={[
            { label: 'Cartão de Crédito', value: 'CREDITO' },
            { label: 'Cartão de Débito', value: 'DEBITO' },
            { label: 'Pix / Transferência', value: 'PIX' },
            { label: 'Dinheiro', value: 'DINHEIRO' },
            { label: 'Fiado / Caderneta', value: 'FIADO' },
            { label: 'Outro (Vale / Voucher)', value: 'OUTRO' },
          ]}
          onSelect={(val) => setTipo(val as TipoMeio)}
        />

        <PercentInput
          label="Taxa da Maquininha (%)"
          taxaBps={taxaBps}
          onChangeTaxaBps={setTaxaBps}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Em quantos dias o dinheiro cai? (0 = na hora)
        </Text>
        <TextInput
          style={[
            styles.input,
            TabularNums,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          value={prazoDiasStr}
          onChangeText={setPrazoDiasStr}
          keyboardType="numeric"
        />

        <View
          style={[
            styles.toggleRow,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.toggleTitle, { color: colors.text }]}>Mostrar na hora de vender</Text>
            <Text style={[styles.toggleDesc, { color: colors.textSecondary }]}>
              Deixe ligado para aparecer nas opções de venda e nas Ordens de Serviço.
            </Text>
          </View>
          <Switch
            value={ativo}
            onValueChange={setAtivo}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <AppButton
          title="Salvar Forma de Pagamento"
          onPress={salvarMeio}
          loading={salvando}
          variant="primary"
          size="lg"
        />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 10,
  },
  card: {
    borderRadius: Radius.lg,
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
    fontWeight: '800',
  },
  cardStatus: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  actionsWrap: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  taxaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  taxaLabel: {
    fontSize: 12,
  },
  taxaValue: {
    fontSize: 13,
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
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
});
