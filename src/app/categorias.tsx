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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Plus,
  X,
  CheckCircle2,
  Trash2,
  Edit2,
  FolderTree,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import type { Categoria } from '@/database/types';
import type { TipoCategoriaEnum } from '@/repositories/categoria.repository';
import { SelectInput } from '@/components/ui/select-input';
import { Colors } from '@/constants/theme';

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
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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
    setCor(cat.corHex || PALETA_CORES[0]);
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
          tipo: tipo,
          corHex: cor,
        });
        Alert.alert('Sucesso', 'Categoria atualizada!');
      } else {
        await repo.criar({
          nome: nome.trim(),
          tipo: tipo,
          corHex: cor,
        });
        Alert.alert('Sucesso', 'Categoria criada com sucesso!');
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
    Alert.alert(
      'Excluir Categoria',
      `Deseja excluir a categoria "${cat.nome}"?`,
      [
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
      ]
    );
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Categorias</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {categorias.length} {categorias.length === 1 ? 'categoria' : 'categorias'}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={abrirModalNovo}>
          <Plus size={18} color="#FFF" />
          <Text style={styles.addBtnText}>Nova</Text>
        </TouchableOpacity>
      </View>

      {/* Seletor limpo de Filtro por Tipo */}
      <View style={styles.filterSection}>
        <SelectInput
          placeholder="Filtrar por tipo..."
          value={filtroTipo}
          options={[
            { label: 'Todas as Categorias', value: 'TODOS' },
            ...OPCOES_TIPO,
          ]}
          onSelect={(val) => setFiltroTipo(String(val))}
        />
      </View>

      {/* Lista */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : categorias.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FolderTree size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhuma categoria encontrada</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Crie categorias para agrupar e organizar seus produtos, serviços e despesas.
          </Text>
          <TouchableOpacity
            style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
            onPress={abrirModalNovo}>
            <Plus size={16} color="#FFF" />
            <Text style={styles.emptyBtnText}>Criar Primeira Categoria</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={categorias}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.catCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.colorDot, { backgroundColor: item.corHex || colors.primary }]} />

              <View style={styles.catInfo}>
                <Text style={[styles.catName, { color: colors.text }]}>{item.nome}</Text>
                <Text style={[styles.catType, { color: colors.textSecondary }]}>
                  Tipo: {item.tipo}
                </Text>
              </View>

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => abrirModalEditar(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Edit2 size={16} color={colors.primary} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => confirmarExclusao(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Modal Nova / Editar Categoria */}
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
                {categoriaEditando ? 'Editar Categoria' : 'Nova Categoria'}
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
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome da Categoria *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: Bebidas, Limpeza, Sobremesas..."
                placeholderTextColor={colors.textSecondary}
                value={nome}
                onChangeText={setNome}
                returnKeyType="done"
              />

              <SelectInput
                label="Tipo de Aplicação"
                value={tipo}
                options={OPCOES_TIPO}
                onSelect={(val) => setTipo(val as TipoCategoriaEnum)}
              />

              <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 4 }]}>
                Cor de Identificação
              </Text>
              <View style={styles.colorPaletteRow}>
                {PALETA_CORES.map((corHex) => {
                  const selected = cor === corHex;
                  return (
                    <TouchableOpacity
                      key={corHex}
                      style={[
                        styles.colorBall,
                        { backgroundColor: corHex },
                        selected && { borderColor: colors.text, borderWidth: 3 },
                      ]}
                      onPress={() => setCor(corHex)}
                    />
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                disabled={salvando}
                onPress={salvarCategoria}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFF" />
                    <Text style={styles.submitBtnText}>
                      {categoriaEditando ? 'Atualizar Categoria' : 'Salvar Categoria'}
                    </Text>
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  addBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  filterSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
    gap: 6,
  },
  emptyBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  catCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  colorDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: 14,
  },
  catInfo: {
    flex: 1,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
  },
  catType: {
    fontSize: 12,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    padding: 6,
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
  colorPaletteRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 8,
    marginBottom: 16,
  },
  colorBall: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
