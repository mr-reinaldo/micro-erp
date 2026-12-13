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
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useDatabase } from '@/database';
import { CategoriaRepository, type TipoCategoriaEnum } from '@/repositories/categoria.repository';
import type { Categoria } from '@/database/types';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';

const PALETA_CORES = [
  '#0F6B73', // Verde-petróleo da marca
  '#FF7043', // Brasa da marca
  '#0D7A5F', // Esmeralda
  '#B86208', // Âmbar
  '#2563EB', // Azul cobalto
  '#7C3AED', // Violeta
  '#C92A42', // Rubi
  '#475569', // Grafite
];

const OPCOES_TIPO = [
  { label: 'Produto', value: 'PRODUTO' },
  { label: 'Serviço', value: 'SERVICO' },
  { label: 'Gasto / Conta', value: 'DESPESA' },
  { label: 'Entrada Extra', value: 'RECEITA' },
];

export default function CategoriasScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');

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
        filtroTipo === 'TODOS' ? undefined : (filtroTipo as TipoCategoriaEnum),
      );
      setCategorias(lista);
    } catch (err) {
      console.error('[Categorias] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtroTipo]);

  useFocusEffect(
    useCallback(() => {
      carregarCategorias();
    }, [carregarCategorias]),
  );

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
      Alert.alert('Validação', 'Informe o nome da categoria.');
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
      } else {
        await repo.criar({
          nome: nome.trim(),
          tipo,
          corHex: cor,
        });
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
    Alert.alert('Remover Categoria', `Deseja remover a categoria "${cat.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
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
        return 'Gasto / Conta';
      case 'RECEITA':
        return 'Entrada Extra';
      default:
        return t;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Categorias"
        onBack={() => router.back()}
        actionLabel="Nova"
        onAction={abrirModalNovo}
        noBorder
      />

      <View style={styles.filterSection}>
        <SelectInput
          compact
          leftIcon="categorias"
          value={filtroTipo}
          options={[{ label: 'Todos os Tipos', value: 'TODOS' }, ...OPCOES_TIPO]}
          onSelect={(val) => setFiltroTipo(String(val))}
        />
      </View>

      {loading ? (
        <LoadingState message="Carregando categorias..." />
      ) : categorias.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="categorias" size={32} color={colors.primary} accent={colors.accent} />}
          title="Nenhuma categoria encontrada"
          description="Toque em '+ Nova' no topo para organizar seus produtos, serviços e despesas."
        />
      ) : (
        <FlatList
          data={categorias}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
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
          )}
        />
      )}

      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={categoriaEditando ? 'Editar Categoria' : 'Nova Categoria'}
        subtitle="Ajuda a separar seus produtos, serviços e contas"
        closeOnBackdrop={false}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nome da Categoria *</Text>
        <TextInput
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
          placeholder="Ex: Bebidas, Cosméticos, Contas Fixas..."
          placeholderTextColor={colors.textMuted}
          value={nome}
          onChangeText={setNome}
        />

        <SelectInput
          label="Serve para organizar o quê?"
          leftIcon="categorias"
          value={tipo}
          options={OPCOES_TIPO}
          onSelect={(val) => setTipo(val as TipoCategoriaEnum)}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Cor Identificadora</Text>
        <View style={styles.paletteRow}>
          {PALETA_CORES.map((c) => {
            const isSelected = cor === c;
            return (
              <TouchableOpacity
                key={c}
                style={[
                  styles.paletteColor,
                  { backgroundColor: c },
                  isSelected && { borderColor: colors.text, borderWidth: 3 },
                ]}
                activeOpacity={0.8}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                onPress={() => setCor(c)}
              />
            );
          })}
        </View>

        <AppButton
          title={categoriaEditando ? 'Salvar Alterações' : 'Cadastrar Categoria'}
          onPress={salvarCategoria}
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
  filterSection: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 10,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  colorBadge: {
    width: 14,
    height: 36,
    borderRadius: 6,
  },
  catInfo: {
    flex: 1,
    marginLeft: 12,
  },
  catName: {
    fontSize: 15,
    fontWeight: '800',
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
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  paletteColor: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
});
