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
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useDatabase } from '@/database';
import { ServicoRepository, type ServicoComCategoria } from '@/repositories/servico.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import type { Categoria } from '@/database/types';
import { formatCentavosToBRL } from '@/utils/currency';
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

export default function ServicosScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [servicosList, setServicosList] = useState<ServicoComCategoria[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Novo / Editar Serviço (Corrigido: sem duplicar modalBottomInset!)
  const [modalAberto, setModalAberto] = useState(false);
  const [servicoEditando, setServicoEditando] = useState<ServicoComCategoria | null>(null);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valorCentavos, setValorCentavos] = useState(0);
  const [custoCentavos, setCustoCentavos] = useState(0);
  const [garantiaStr, setGarantiaStr] = useState('30');
  const [modalCategoriaId, setModalCategoriaId] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);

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

  const carregarDados = useCallback(async () => {
    try {
      const servicoRepo = new ServicoRepository(db);
      const catRepo = new CategoriaRepository(db);

      const [lista, cats] = await Promise.all([
        servicoRepo.listar({
          query: buscaDebounced,
          categoriaId: categoriaId ?? undefined,
        }),
        catRepo.listar('SERVICO'),
      ]);

      setServicosList(lista);
      setCategorias(cats);
    } catch (err) {
      console.error('[Servicos] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, buscaDebounced, categoriaId]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const abrirModalNovo = () => {
    setServicoEditando(null);
    setNome('');
    setDescricao('');
    setValorCentavos(0);
    setCustoCentavos(0);
    setGarantiaStr('30');
    setModalCategoriaId(null);
    setModalAberto(true);
  };

  const abrirModalEditar = (servico: ServicoComCategoria) => {
    setServicoEditando(servico);
    setNome(servico.nome);
    setDescricao(servico.descricao ?? '');
    setValorCentavos(servico.valorPadraoCentavos);
    setCustoCentavos(servico.custoEstimadoCentavos);
    setGarantiaStr(String(servico.garantiaDias));
    setModalCategoriaId(servico.categoriaId);
    setModalAberto(true);
  };

  const salvarServico = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Informe o nome do serviço.');
      return;
    }
    if (valorCentavos <= 0) {
      Alert.alert('Validação', 'Informe um valor padrão maior que zero.');
      return;
    }

    const garantiaDias = Math.max(0, parseInt(garantiaStr, 10) || 0);

    try {
      setSalvando(true);
      const repo = new ServicoRepository(db);

      if (servicoEditando) {
        await repo.atualizar(servicoEditando.id, {
          nome: nome.trim(),
          descricao: descricao.trim() || null,
          valorPadraoCentavos: valorCentavos,
          custoEstimadoCentavos: custoCentavos,
          garantiaDias,
          categoriaId: modalCategoriaId || null,
        });
      } else {
        await repo.criar({
          nome: nome.trim(),
          descricao: descricao.trim() || undefined,
          valorPadraoCentavos: valorCentavos,
          custoEstimadoCentavos: custoCentavos,
          garantiaDias,
          categoriaId: modalCategoriaId || undefined,
        });
      }

      setModalAberto(false);
      carregarDados();
    } catch (err: any) {
      Alert.alert('Erro ao salvar serviço', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (servico: ServicoComCategoria) => {
    Alert.alert('Remover Serviço', `Deseja remover o serviço "${servico.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          try {
            const repo = new ServicoRepository(db);
            await repo.softDelete(servico.id);
            carregarDados();
          } catch (err: any) {
            Alert.alert('Erro ao excluir', err.message ?? String(err));
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Serviços"
        onBack={() => router.back()}
        actionLabel="Novo"
        onAction={abrirModalNovo}
        noBorder
      />

      <View style={styles.toolbarWrap}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar serviço por nome ou código..."
        />

        {categorias.length > 0 ? (
          <SelectInput
            compact
            leftIcon="categorias"
            value={categoriaId ?? ''}
            options={[
              { label: 'Todas as Categorias', value: '' },
              ...categorias.map((c) => ({
                label: c.nome,
                value: c.id,
                color: c.corHex ?? undefined,
              })),
            ]}
            onSelect={(val) => setCategoriaId(val === '' ? null : Number(val))}
          />
        ) : null}
      </View>

      {loading ? (
        <LoadingState message="Carregando catálogo de serviços..." />
      ) : servicosList.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="servicos" size={32} color={colors.primary} accent={colors.accent} />}
          title={busca.trim() || categoriaId ? 'Nenhum serviço encontrado' : 'Nenhum serviço cadastrado'}
          description="Toque em '+ Novo' no topo para cadastrar serviços e mão de obra usados no PDV e nas Ordens de Serviço."
        />
      ) : (
        <FlatList
          data={servicosList}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View
              style={[
                styles.serviceCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
            >
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
                  <AppIcon name="servicos" size={20} color={colors.primary} accent={colors.accent} />
                </View>

                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  <Text style={[styles.cardSub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.categoriaNome || 'Mão de obra / Serviço'}
                  </Text>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.backgroundElement }]}
                    activeOpacity={0.72}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => abrirModalEditar(item)}
                  >
                    <AppIcon name="editar" size={15} color={colors.text} accent={colors.accent} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.dangerSoft }]}
                    activeOpacity={0.72}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => confirmarExclusao(item)}
                  >
                    <AppIcon name="excluir" size={15} color={colors.danger} accent={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>

              {item.descricao ? (
                <Text style={[styles.cardDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                  {item.descricao}
                </Text>
              ) : null}

              <View style={[styles.cardBottom, { borderTopColor: colors.border }]}>
                <Text style={[styles.priceValue, TabularNums, { color: colors.primary }]}>
                  {formatCentavosToBRL(item.valorPadraoCentavos)}
                </Text>

                {item.garantiaDias > 0 ? (
                  <View style={[styles.garantiaBadge, { backgroundColor: colors.successSoft }]}>
                    <AppIcon name="garantia" size={13} color={colors.success} accent={colors.accent} />
                    <Text style={[styles.garantiaText, { color: colors.success }]}>
                      {item.garantiaDias} dias de garantia
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.noGarantia, { color: colors.textMuted }]}>Sem garantia</Text>
                )}
              </View>
            </View>
          )}
        />
      )}

      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={servicoEditando ? 'Editar Serviço' : 'Novo Serviço'}
        subtitle="Preço cobrado, gasto com material e garantia"
        closeOnBackdrop={false}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nome do Serviço *</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Corte masculino, Limpeza de ar, Formatação..."
          placeholderTextColor={colors.textMuted}
          value={nome}
          onChangeText={setNome}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>O que está incluso? (Opcional)</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Mão de obra + revisão geral"
          placeholderTextColor={colors.textMuted}
          value={descricao}
          onChangeText={setDescricao}
        />

        <View style={styles.twoCols}>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Preço do Serviço"
              required
              centavos={valorCentavos}
              onChangeCentavos={setValorCentavos}
            />
          </View>
          <View style={{ flex: 1 }}>
            <CurrencyInput
              label="Gasto c/ Material"
              centavos={custoCentavos}
              onChangeCentavos={setCustoCentavos}
            />
          </View>
        </View>

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Garantia em Dias (Opcional)</Text>
        <TextInput
          style={[
            styles.input,
            TabularNums,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="30"
          placeholderTextColor={colors.textMuted}
          value={garantiaStr}
          onChangeText={setGarantiaStr}
          keyboardType="numeric"
        />

        {categorias.length > 0 ? (
          <SelectInput
            label="Categoria"
            leftIcon="categorias"
            value={modalCategoriaId ?? ''}
            options={[
              { label: 'Sem categoria', value: '' },
              ...categorias.map((c) => ({
                label: c.nome,
                value: c.id,
                color: c.corHex ?? undefined,
              })),
            ]}
            onSelect={(val) => setModalCategoriaId(val === '' ? null : Number(val))}
          />
        ) : null}

        <AppButton
          title={servicoEditando ? 'Salvar Alterações' : 'Cadastrar Serviço'}
          onPress={salvarServico}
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
  serviceCard: {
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
    paddingRight: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 2,
  },
  cardDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  cardActions: {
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  garantiaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  garantiaText: {
    fontSize: 11,
    fontWeight: '700',
  },
  noGarantia: {
    fontSize: 12,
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
  twoCols: {
    flexDirection: 'row',
    gap: 10,
  },
});
