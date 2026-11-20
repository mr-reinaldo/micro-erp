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
import { eq, isNull, and, like, or } from 'drizzle-orm';
import {
  ArrowLeft,
  Search,
  Truck,
  Plus,
  X,
  CheckCircle2,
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
import { Colors } from '@/constants/theme';

export default function FornecedoresScreen() {
  const db = useDatabase();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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

  const abrirModalEditar = (item: Fornecedor) => {
    setEditando(item);
    setNome(item.nome);
    setContatoNome(item.contatoNome ?? '');
    setTelefone(item.telefone ?? '');
    setDocumento(item.documento ?? '');
    setChavePix(item.chavePix ?? '');
    setModalAberto(true);
  };

  const salvarFornecedor = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Por favor, informe a razão social ou nome do fornecedor.');
      return;
    }

    try {
      setSalvando(true);
      if (editando) {
        await db
          .update(fornecedores)
          .set({
            nome: nome.trim(),
            contatoNome: contatoNome.trim() || null,
            telefone: telefone.trim() || null,
            documento: documento.trim() || null,
            chavePix: chavePix.trim() || null,
            updatedAt: nowISO(),
          })
          .where(eq(fornecedores.id, editando.id));
        Alert.alert('Sucesso', 'Fornecedor atualizado!');
      } else {
        await db.insert(fornecedores).values({
          nome: nome.trim(),
          contatoNome: contatoNome.trim() || undefined,
          telefone: telefone.trim() || undefined,
          documento: documento.trim() || undefined,
          chavePix: chavePix.trim() || undefined,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        });
        Alert.alert('Sucesso', 'Fornecedor cadastrado!');
      }

      setModalAberto(false);
      carregarFornecedores();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (item: Fornecedor) => {
    Alert.alert(
      'Excluir Fornecedor',
      `Deseja remover "${item.nome}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await db
                .update(fornecedores)
                .set({ deletedAt: nowISO(), updatedAt: nowISO() })
                .where(eq(fornecedores.id, item.id));
              carregarFornecedores();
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Fornecedores</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {lista.length} {lista.length === 1 ? 'fornecedor cadastrado' : 'fornecedores cadastrados'}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={abrirModalNovo}>
          <Plus size={18} color="#FFF" />
          <Text style={styles.addBtnText}>Novo</Text>
        </TouchableOpacity>
      </View>

      {/* Busca */}
      <View style={styles.searchSection}>
        <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Search size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Buscar por razão social, contato ou CNPJ..."
            placeholderTextColor={colors.textSecondary}
            value={busca}
            onChangeText={setBusca}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {/* Lista */}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : lista.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Truck size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {busca ? 'Nenhum fornecedor encontrado' : 'Nenhum fornecedor cadastrado'}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Cadastre os distribuidores e representantes que fornecem suas mercadorias.
          </Text>
          {!busca && (
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={abrirModalNovo}>
              <Plus size={16} color="#FFF" />
              <Text style={styles.emptyBtnText}>Cadastrar Primeiro Fornecedor</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={lista}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={styles.cardMain}>
                  <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  {item.contatoNome && (
                    <View style={styles.contactRow}>
                      <User size={12} color={colors.textSecondary} />
                      <Text style={[styles.contactText, { color: colors.textSecondary }]}>
                        Contato: {item.contatoNome}
                      </Text>
                    </View>
                  )}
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

              <View style={[styles.detailsRow, { borderTopColor: colors.border }]}>
                {item.documento && (
                  <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                    CNPJ: {formatDocument(item.documento)}
                  </Text>
                )}

                {item.telefone && (
                  <View style={styles.detailBox}>
                    <Phone size={13} color={colors.textSecondary} />
                    <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                      {formatPhone(item.telefone)}
                    </Text>
                  </View>
                )}

                {item.chavePix && (
                  <View style={styles.detailBox}>
                    <QrCode size={13} color={colors.textSecondary} />
                    <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                      Pix: {item.chavePix}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}
        />
      )}

      {/* Modal */}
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
                {editando ? 'Editar Fornecedor' : 'Novo Fornecedor'}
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
                Razão Social ou Nome Fantasia *
              </Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: Distribuidora Nacional de Bebidas Ltda"
                placeholderTextColor={colors.textSecondary}
                value={nome}
                onChangeText={setNome}
                returnKeyType="next"
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome do Representante / Contato</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: Carlos Representações"
                placeholderTextColor={colors.textSecondary}
                value={contatoNome}
                onChangeText={setContatoNome}
                returnKeyType="next"
              />

              <View style={styles.twoInputsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>CNPJ ou CPF</Text>
                  <TextInput
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                    placeholder="00.000.000/0000-00"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    value={documento}
                    onChangeText={setDocumento}
                    returnKeyType="next"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Telefone / WhatsApp</Text>
                  <TextInput
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                    placeholder="(00) 00000-0000"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="phone-pad"
                    value={telefone}
                    onChangeText={setTelefone}
                    returnKeyType="next"
                  />
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Chave PIX para Pagamento</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="CNPJ, E-mail, Celular ou Chave Aleatória"
                placeholderTextColor={colors.textSecondary}
                value={chavePix}
                onChangeText={setChavePix}
                returnKeyType="done"
              />

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                disabled={salvando}
                onPress={salvarFornecedor}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFF" />
                    <Text style={styles.submitBtnText}>
                      {editando ? 'Atualizar Fornecedor' : 'Salvar Fornecedor'}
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
  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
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
  card: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardMain: {
    flex: 1,
    marginRight: 12,
  },
  cardName: {
    fontSize: 15,
    fontWeight: '700',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  contactText: {
    fontSize: 12,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    padding: 6,
  },
  detailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  detailText: {
    fontSize: 12,
  },
  detailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
  twoInputsRow: {
    flexDirection: 'row',
    gap: 10,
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
