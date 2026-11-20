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
import { eq, isNull, and, like, or } from 'drizzle-orm';
import {
  ArrowLeft,
  Search,
  Truck,
  Plus,
  Phone,
  Trash2,
  Edit2,
  QrCode,
  User,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { fornecedores } from '@/database/schema';
import type { Fornecedor } from '@/database/types';
import { formatDocument } from '@/utils/document';
import { formatPhone } from '@/utils/phone';
import { nowISO } from '@/utils/date';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { DocumentInput, PhoneInput } from '@/components/ui/masked-inputs';

export default function FornecedoresScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [lista, setLista] = useState<Fornecedor[]>([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Fornecedor | null>(null);
  const [nome, setNome] = useState('');
  const [contatoNome, setContatoNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [documento, setDocumento] = useState('');
  const [chavePix, setChavePix] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregarFornecedores = useCallback(async () => {
    try {
      const conditions = [isNull(fornecedores.deletedAt)];

      if (busca.trim()) {
        const termo = `%${busca.trim()}%`;
        conditions.push(
          or(
            like(fornecedores.nome, termo),
            like(fornecedores.contatoNome, termo),
            like(fornecedores.documento, termo)
          )!
        );
      }

      const rows = await db
        .select()
        .from(fornecedores)
        .where(and(...conditions));

      setLista(rows);
    } catch (err) {
      console.error('[Fornecedores] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca]);

  React.useEffect(() => {
    carregarFornecedores();
  }, [carregarFornecedores]);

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
    setModalAberto(true);
  };

  const abrirModalEditar = (forn: Fornecedor) => {
    setEditando(forn);
    setNome(forn.nome);
    setContatoNome(forn.contatoNome ?? '');
    setTelefone(forn.telefone ?? '');
    setDocumento(forn.documento ?? '');
    setChavePix(forn.chavePix ?? '');
    setModalAberto(true);
  };

  const salvarFornecedor = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Por favor, informe a razão social ou nome fantasia.');
      return;
    }

    try {
      setSalvando(true);
      const agora = nowISO();

      if (editando) {
        await db
          .update(fornecedores)
          .set({
            nome: nome.trim(),
            contatoNome: contatoNome.trim() || null,
            telefone: telefone.trim() || null,
            documento: documento.trim() || null,
            chavePix: chavePix.trim() || null,
            updatedAt: agora,
          })
          .where(eq(fornecedores.id, editando.id));

        Alert.alert('Sucesso', 'Fornecedor atualizado com sucesso!');
      } else {
        await db.insert(fornecedores).values({
          nome: nome.trim(),
          contatoNome: contatoNome.trim() || null,
          telefone: telefone.trim() || null,
          documento: documento.trim() || null,
          chavePix: chavePix.trim() || null,
          createdAt: agora,
          updatedAt: agora,
        });

        Alert.alert('Sucesso', 'Fornecedor cadastrado com sucesso!');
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
    Alert.alert('Excluir Fornecedor', `Deseja remover "${forn.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await db
              .update(fornecedores)
              .set({ deletedAt: nowISO() })
              .where(eq(fornecedores.id, forn.id));
            carregarFornecedores();
          } catch (err: any) {
            Alert.alert('Erro ao excluir', err.message ?? String(err));
          }
        },
      },
    ]);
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Fornecedores</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {lista.length} {lista.length === 1 ? 'fornecedor' : 'fornecedores'}
          </Text>
        </View>

        {lista.length > 0 ? (
          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: colors.primary }, Shadows.button]}
            activeOpacity={0.75}
            onPress={abrirModalNovo}
          >
            <Plus size={18} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.newBtnText}>Novo</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Busca */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Search size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Buscar por razão social, contato ou CNPJ..."
            placeholderTextColor={colors.textSecondary}
            value={busca}
            onChangeText={setBusca}
          />
        </View>
      </View>

      {/* Lista / Empty State */}
      {loading ? (
        <LoadingState message="Carregando fornecedores..." />
      ) : lista.length === 0 ? (
        <EmptyState
          icon={<Truck size={36} color={colors.primary} />}
          title="Nenhum fornecedor cadastrado"
          description="Cadastre parceiros e fornecedores para compras e pagamento de faturas."
          actionTitle="Cadastrar Fornecedor"
          actionIcon={<Plus size={18} color="#FFFFFF" strokeWidth={2.2} />}
          onAction={abrirModalNovo}
        />
      ) : (
        <FlatList
          data={lista}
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
                Shadows.card,
              ]}
            >
              <View style={styles.cardTop}>
                <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
                  <Truck size={20} color="#D97706" strokeWidth={2} />
                </View>

                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  {item.contatoNome ? (
                    <View style={styles.contactRow}>
                      <User size={12} color={colors.textSecondary} />
                      <Text style={[styles.contactText, { color: colors.textSecondary }]}>
                        {item.contatoNome}
                      </Text>
                    </View>
                  ) : null}
                  {item.documento ? (
                    <Text style={[styles.docText, { color: colors.textSecondary }]}>
                      {formatDocument(item.documento)}
                    </Text>
                  ) : null}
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

              {(item.telefone || item.chavePix) && (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <View style={styles.cardBottom}>
                    {item.telefone ? (
                      <View style={styles.bottomItem}>
                        <Phone size={13} color={colors.primary} />
                        <Text style={[styles.bottomText, { color: colors.text }]}>
                          {formatPhone(item.telefone)}
                        </Text>
                      </View>
                    ) : null}

                    {item.chavePix ? (
                      <View style={styles.bottomItem}>
                        <QrCode size={13} color="#16A34A" />
                        <Text style={[styles.bottomText, { color: colors.text }]} numberOfLines={1}>
                          Pix: {item.chavePix}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </>
              )}
            </View>
          )}
        />
      )}

      {/* Modal Criar/Editar com AppModal para respeitar os botões do Android */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={editando ? 'Editar Fornecedor' : 'Novo Fornecedor'}
        subtitle="Dados cadastrais e chave de pagamento"
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Razão Social / Nome Fantasia *</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: Distribuidora Central Ltda"
          placeholderTextColor={colors.textSecondary}
          value={nome}
          onChangeText={setNome}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome do Contato / Vendedor</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: Carlos Representante"
          placeholderTextColor={colors.textSecondary}
          value={contatoNome}
          onChangeText={setContatoNome}
        />

        <DocumentInput
          label="CNPJ ou CPF do Fornecedor"
          value={documento}
          onChangeDocument={(limpo) => setDocumento(limpo)}
        />

        <PhoneInput
          label="Telefone / WhatsApp"
          value={telefone}
          onChangePhone={(limpo) => setTelefone(limpo)}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Chave Pix para Pagamento</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: financeiro@distribuidora.com.br"
          placeholderTextColor={colors.textSecondary}
          value={chavePix}
          onChangeText={setChavePix}
        />

        <View style={styles.modalActions}>
          <AppButton
            title={editando ? 'Atualizar Fornecedor' : 'Cadastrar Fornecedor'}
            onPress={salvarFornecedor}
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
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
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
    alignItems: 'flex-start',
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  contactText: {
    fontSize: 12,
  },
  docText: {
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
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 10,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
  },
  bottomItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bottomText: {
    fontSize: 12,
    fontWeight: '600',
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
    marginTop: 4,
  },
});
