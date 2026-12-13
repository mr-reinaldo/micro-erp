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
import { FornecedorRepository } from '@/repositories/fornecedor.repository';
import type { Fornecedor } from '@/database/types';
import { formatDocument, isValidDocument } from '@/utils/document';
import { formatPhone, isValidPhone } from '@/utils/phone';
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
import { DocumentInput, PhoneInput } from '@/components/ui/masked-inputs';

const PAGE_SIZE = 60;

export default function FornecedoresScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [lista, setLista] = useState<Fornecedor[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Fornecedor | null>(null);
  const [nome, setNome] = useState('');
  const [contatoNome, setContatoNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [documento, setDocumento] = useState('');
  const [chavePix, setChavePix] = useState('');
  const [observacoes, setObservacoes] = useState('');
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

  const carregarFornecedores = useCallback(async () => {
    try {
      const repo = new FornecedorRepository(db);
      const rows = await repo.listar({ query: buscaDebounced, limit: PAGE_SIZE, offset: 0 });
      setLista(rows);
      setHasMore(rows.length === PAGE_SIZE);
    } catch (err) {
      console.error('[Fornecedores] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, buscaDebounced]);

  useFocusEffect(
    useCallback(() => {
      carregarFornecedores();
    }, [carregarFornecedores]),
  );

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const repo = new FornecedorRepository(db);
      const mais = await repo.listar({
        query: buscaDebounced,
        limit: PAGE_SIZE,
        offset: lista.length,
      });
      setLista((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    carregarFornecedores();
  };

  const abrirModalNovo = () => {
    setEditando(null);
    setNome('');
    setContatoNome('');
    setTelefone('');
    setDocumento('');
    setChavePix('');
    setObservacoes('');
    setModalAberto(true);
  };

  const abrirModalEditar = (forn: Fornecedor) => {
    setEditando(forn);
    setNome(forn.nome);
    setContatoNome(forn.contatoNome ?? '');
    setTelefone(forn.telefone ?? '');
    setDocumento(forn.documento ?? '');
    setChavePix(forn.chavePix ?? '');
    setObservacoes(forn.observacoes ?? '');
    setModalAberto(true);
  };

  const salvarFornecedor = async () => {
    if (!nome.trim()) {
      Alert.alert('Atenção', 'Informe o nome da empresa ou fornecedor.');
      return;
    }
    if (documento.trim() && !isValidDocument(documento)) {
      Alert.alert('Documento Inválido', 'Confira os dígitos do CNPJ ou CPF informado.');
      return;
    }
    if (telefone.trim() && !isValidPhone(telefone)) {
      Alert.alert('Telefone Inválido', 'Informe um DDD e número de telefone válido (10 ou 11 dígitos).');
      return;
    }

    try {
      setSalvando(true);
      const repo = new FornecedorRepository(db);

      if (editando) {
        await repo.atualizar(editando.id, {
          nome: nome.trim(),
          contatoNome: contatoNome.trim() || null,
          telefone: telefone.trim() || null,
          documento: documento.trim() || null,
          chavePix: chavePix.trim() || null,
          observacoes: observacoes.trim() || null,
        });
      } else {
        await repo.criar({
          nome: nome.trim(),
          contatoNome: contatoNome.trim() || undefined,
          telefone: telefone.trim() || undefined,
          documento: documento.trim() || undefined,
          chavePix: chavePix.trim() || undefined,
          observacoes: observacoes.trim() || undefined,
        });
      }

      setModalAberto(false);
      carregarFornecedores();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (forn: Fornecedor) => {
    Alert.alert('Remover Fornecedor', `Deseja remover "${forn.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          try {
            const repo = new FornecedorRepository(db);
            await repo.softDelete(forn.id);
            carregarFornecedores();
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
        title="Fornecedores"
        onBack={() => router.back()}
        actionLabel="Novo"
        onAction={abrirModalNovo}
        noBorder
      />

      <View style={styles.searchWrap}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome do fornecedor, vendedor ou CNPJ..."
        />
      </View>

      {loading ? (
        <LoadingState message="Carregando fornecedores..." />
      ) : lista.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="fornecedores" size={32} color={colors.primary} accent={colors.accent} />}
          title={busca.trim() ? 'Nenhum fornecedor encontrado' : 'Nenhum fornecedor cadastrado'}
          description="Toque em '+ Novo' no topo para cadastrar distribuidoras, representantes e anotações de contato."
        />
      ) : (
        <FlatList
          data={lista}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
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
                Shadows.card,
              ]}
            >
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
                  <AppIcon name="fornecedores" size={20} color={colors.primary} accent={colors.accent} />
                </View>

                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  <Text style={[styles.cardSub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.contatoNome ? `Contato: ${item.contatoNome}` : 'Fornecedor comercial'}
                    {item.documento ? ` · ${formatDocument(item.documento)}` : ''}
                  </Text>
                  {item.observacoes ? (
                    <Text style={[styles.cardObs, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.observacoes}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={[styles.iconActionBtn, { backgroundColor: colors.backgroundElement }]}
                    activeOpacity={0.72}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => abrirModalEditar(item)}
                  >
                    <AppIcon name="editar" size={15} color={colors.text} accent={colors.accent} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                    activeOpacity={0.72}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    onPress={() => confirmarExclusao(item)}
                  >
                    <AppIcon name="excluir" size={15} color={colors.danger} accent={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>

              {item.telefone || item.chavePix ? (
                <View style={[styles.cardBottom, { borderTopColor: colors.border }]}>
                  {item.telefone ? (
                    <Text style={[styles.bottomMeta, TabularNums, { color: colors.text }]}>
                      Tel: {formatPhone(item.telefone)}
                    </Text>
                  ) : null}
                  {item.chavePix ? (
                    <Text
                      style={[styles.bottomMeta, { color: colors.primary }]}
                      numberOfLines={1}
                    >
                      Pix: {item.chavePix}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          )}
        />
      )}

      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={editando ? 'Editar Fornecedor' : 'Novo Fornecedor'}
        subtitle="Guarde o contato de quem vende mercadoria para você"
        closeOnBackdrop={false}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Nome da Empresa ou Fornecedor *
        </Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Distribuidora Central"
          placeholderTextColor={colors.textMuted}
          value={nome}
          onChangeText={setNome}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Nome do Vendedor / Representante
        </Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Roberto"
          placeholderTextColor={colors.textMuted}
          value={contatoNome}
          onChangeText={setContatoNome}
        />

        <DocumentInput
          label="CNPJ ou CPF"
          placeholder="00.000.000/0000-00"
          value={documento}
          onChangeDocument={(_l, formatado) => setDocumento(formatado)}
        />

        <PhoneInput
          value={telefone}
          onChangePhone={(_l, formatado) => setTelefone(formatado)}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
          Chave Pix do Fornecedor (Opcional)
        </Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Só para você consultar quando for pagar"
          placeholderTextColor={colors.textMuted}
          value={chavePix}
          onChangeText={setChavePix}
          autoCapitalize="none"
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Observações</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Prazo de entrega 5 dias · Pedido mínimo"
          placeholderTextColor={colors.textMuted}
          value={observacoes}
          onChangeText={setObservacoes}
        />

        <AppButton
          title={editando ? 'Salvar Alterações' : 'Cadastrar Fornecedor'}
          onPress={salvarFornecedor}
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
  searchWrap: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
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
  cardObs: {
    fontSize: 11,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomMeta: {
    fontSize: 12,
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
});
