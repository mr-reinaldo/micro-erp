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
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Edit2,
  Tag,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import type { Categoria } from '@/database/types';
import type { TipoCategoriaEnum } from '@/repositories/categoria.repository';
import { SelectInput } from '@/components/ui/select-input';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';

const PALETA_CORES = [
  '#0F6B73', // Verde-petróleo da marca
  '#2563EB', // Azul
  '#16A34A', // Verde
  '#EA580C', // Laranja
  '#9333EA', // Roxo
  '#DC2626', // Vermelho
  '#0D9488', // Teal
  '#475569', // Grafite
];

const OPCOES_TIPO = [
  { label: 'Produto', value: 'PRODUTO' },
  { label: 'Serviço', value: 'SERVICO' },
  { label: 'Despesa Operacional', value: 'DESPESA' },
  { label: 'Receita Diversa', value: 'RECEITA' },
];

export default function CategoriasScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');

  // Modal
  const [modalAberto, setModalAberto] = useState(false);
  const [categoriaEditando, setCategoriaEditando] = useState<Categoria | null>(null);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoCategoriaEnum>('PRODUTO');
  const [cor, setCor] = useState(PALETA_CORES[0]);
  const [salvando, setSalvando] = useState(false);

  const carregarCategorias = useCallback(async () => {
    try {
      const repo = new CategoriaRepository(db);
      const lista = await repo.listar(
        filtroTipo === 'TODOS' ? undefined : (filtroTipo as TipoCategoriaEnum)
      );
      setCategorias(lista);
    } catch (err) {
      console.error('[Categorias] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtroTipo]);

  React.useEffect(() => {
    carregarCategorias();
  }, [carregarCategorias]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarCategorias();
  };

  const abrirModalNovo = () => {
    setCategoriaEditando(null);
    setNome('');
    setTipo('PRODUTO');
    setCor(PALETA_CORES[0]);
    setModalAberto(true);
  };

  const abrirModalEditar = (cat: Categoria) => {
    setCategoriaEditando(cat);
    setNome(cat.nome);
    setTipo(cat.tipo as TipoCategoriaEnum);
    setCor(cat.corHex ?? PALETA_CORES[0]);
    setModalAberto(true);
  };

  const salvarCategoria = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Por favor, informe o nome da categoria.');
      return;
    }

    try {
      setSalvando(true);
      const repo = new CategoriaRepository(db);

      if (categoriaEditando) {
        await repo.atualizar(categoriaEditando.id, {
          nome: nome.trim(),
          tipo,
          corHex: cor,
        });
        Alert.alert('Sucesso', 'Categoria atualizada com sucesso!');
      } else {
        await repo.criar({
          nome: nome.trim(),
          tipo,
          corHex: cor,
        });
        Alert.alert('Sucesso', 'Categoria cadastrada com sucesso!');
      }

      setModalAberto(false);
      carregarCategorias();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (cat: Categoria) => {
    Alert.alert('Excluir Categoria', `Deseja remover a categoria "${cat.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            const repo = new CategoriaRepository(db);
            await repo.softDelete(cat.id);
            carregarCategorias();
          } catch (err: any) {
            Alert.alert('Erro ao excluir', err.message ?? String(err));
          }
        },
      },
    ]);
  };

  const getTipoLabel = (t: string) => {
    switch (t) {
      case 'PRODUTO':
        return 'Produto';
      case 'SERVICO':
        return 'Serviço';
      case 'DESPESA':
        return 'Despesa';
      case 'RECEITA':
        return 'Receita';
      default:
        return t;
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Categorias</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {categorias.length} {categorias.length === 1 ? 'categoria' : 'categorias'}
          </Text>
        </View>

        {categorias.length > 0 ? (
          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: colors.primary }, Shadows.button]}
            activeOpacity={0.75}
            onPress={abrirModalNovo}
          >
            <Plus size={18} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.newBtnText}>Nova</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Filtro por Tipo */}
      <View style={styles.filterSection}>
        <SelectInput
          label="Filtrar por Tipo"
          value={filtroTipo}
          options={[
            { label: 'Todas as Categorias', value: 'TODOS' },
            ...OPCOES_TIPO,
          ]}
          onSelect={(val) => setFiltroTipo(String(val))}
        />
      </View>

      {/* Lista / Empty State */}
      {loading ? (
        <LoadingState message="Carregando categorias..." />
      ) : categorias.length === 0 ? (
        <EmptyState
          icon={<Tag size={36} color={colors.primary} />}
          title="Nenhuma categoria encontrada"
          description="Crie categorias para classificar produtos no estoque e despesas no caixa."
          actionTitle="Criar Categoria"
          actionIcon={<Plus size={18} color="#FFFFFF" strokeWidth={2.2} />}
          onAction={abrirModalNovo}
        />
      ) : (
        <FlatList
          data={categorias}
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
                styles.categoryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                Shadows.card,
              ]}
            >
              <View
                style={[
                  styles.colorBadge,
                  { backgroundColor: item.corHex ?? colors.primary },
                ]}
              />

              <View style={styles.catInfo}>
                <Text style={[styles.catName, { color: colors.text }]}>{item.nome}</Text>
                <Text style={[styles.catTipo, { color: colors.textSecondary }]}>
                  {getTipoLabel(item.tipo)}
                </Text>
              </View>

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.backgroundElement }]}
                  activeOpacity={0.7}
                  onPress={() => abrirModalEditar(item)}
                >
                  <Edit2 size={16} color={colors.primary} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.backgroundElement }]}
                  activeOpacity={0.7}
                  onPress={() => confirmarExclusao(item)}
                >
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Modal Criar/Editar com AppModal para respeitar os botões do Android */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={categoriaEditando ? 'Editar Categoria' : 'Nova Categoria'}
        subtitle="Organização de itens e transações"
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome da Categoria *</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: Bebidas e Alimentos"
          placeholderTextColor={colors.textSecondary}
          value={nome}
          onChangeText={setNome}
        />

        <SelectInput
          label="Tipo da Categoria"
          value={tipo}
          options={OPCOES_TIPO}
          onSelect={(val) => setTipo(val as TipoCategoriaEnum)}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Cor de Identificação</Text>
        <View style={styles.paletteRow}>
          {PALETA_CORES.map((c) => {
            const isSelected = cor === c;
            return (
              <TouchableOpacity
                key={c}
                style={[
                  styles.paletteColor,
                  { backgroundColor: c },
                  isSelected && styles.paletteSelected,
                ]}
                activeOpacity={0.8}
                onPress={() => setCor(c)}
              />
            );
          })}
        </View>

        <View style={styles.modalActions}>
          <AppButton
            title={categoriaEditando ? 'Atualizar Categoria' : 'Cadastrar Categoria'}
            onPress={salvarCategoria}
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 12,
    gap: 6,
  },
  newBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  filterSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
    marginBottom: 4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 10,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  colorBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 12,
  },
  catInfo: {
    flex: 1,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
  },
  catTipo: {
    fontSize: 12,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  paletteRow: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 10,
    flexWrap: 'wrap',
  },
  paletteColor: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  paletteSelected: {
    borderWidth: 3,
    borderColor: '#0F6B73',
    transform: [{ scale: 1.15 }],
  },
  modalActions: {
    marginTop: 14,
  },
});
