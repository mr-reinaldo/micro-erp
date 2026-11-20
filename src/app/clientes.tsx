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
  Search,
  Users,
  ShieldCheck,
  Phone,
  Plus,
  X,
  CheckCircle2,
  Trash2,
  Edit2,
  MapPin,
  CircleDollarSign,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ClienteRepository } from '@/repositories/cliente.repository';
import type { Cliente } from '@/database/types';
import { formatDocument } from '@/utils/document';
import { formatPhone } from '@/utils/phone';
import { formatCentavosToBRL, parseBRLToCentavos } from '@/utils/currency';
import { nowISO } from '@/utils/date';
import { Colors } from '@/constants/theme';

export default function ClientesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal
  const [modalAberto, setModalAberto] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<Cliente | null>(null);
  const [nome, setNome] = useState('');
  const [apelido, setApelido] = useState('');
  const [documento, setDocumento] = useState('');
  const [telefone, setTelefone] = useState('');
  const [endereco, setEndereco] = useState('');
  const [limiteFiadoStr, setLimiteFiadoStr] = useState('');
  const [consentimentoLgpd, setConsentimentoLgpd] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregarClientes = useCallback(async () => {
    try {
      const repo = new ClienteRepository(db);
      const lista = await repo.listar({ query: busca });
      setClientes(lista);
    } catch (err) {
      console.error('[Clientes] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca]);

  React.useEffect(() => {
    carregarClientes();
  }, [carregarClientes]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarClientes();
  };

  const abrirModalNovo = () => {
    setClienteEditando(null);
    setNome('');
    setApelido('');
    setDocumento('');
    setTelefone('');
    setEndereco('');
    setLimiteFiadoStr('');
    setConsentimentoLgpd(true);
    setModalAberto(true);
  };

  const abrirModalEditar = (cliente: Cliente) => {
    setClienteEditando(cliente);
    setNome(cliente.nome);
    setApelido(cliente.apelido ?? '');
    setDocumento(cliente.documento ?? '');
    setTelefone(cliente.telefone ?? '');
    setEndereco(cliente.endereco ?? '');
    setLimiteFiadoStr(
      cliente.limiteFiadoCentavos > 0
        ? (cliente.limiteFiadoCentavos / 100).toFixed(2).replace('.', ',')
        : ''
    );
    setConsentimentoLgpd(!!cliente.consentimentoLgpdEm);
    setModalAberto(true);
  };

  const salvarCliente = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Por favor, informe o nome do cliente.');
      return;
    }

    try {
      setSalvando(true);
      const repo = new ClienteRepository(db);
      const limiteCentavos = parseBRLToCentavos(limiteFiadoStr);

      if (clienteEditando) {
        await repo.atualizar(clienteEditando.id, {
          nome: nome.trim(),
          apelido: apelido.trim() || null,
          documento: documento.trim() || null,
          telefone: telefone.trim() || null,
          endereco: endereco.trim() || null,
          limiteFiadoCentavos: limiteCentavos,
          consentimentoLgpdEm: consentimentoLgpd
            ? clienteEditando.consentimentoLgpdEm ?? nowISO()
            : null,
        });
        Alert.alert('Sucesso', 'Cliente atualizado com sucesso!');
      } else {
        await repo.criar({
          nome: nome.trim(),
          apelido: apelido.trim() || undefined,
          documento: documento.trim() || undefined,
          telefone: telefone.trim() || undefined,
          endereco: endereco.trim() || undefined,
          limiteFiadoCentavos: limiteCentavos,
          consentimentoLgpdEm: consentimentoLgpd ? nowISO() : undefined,
        });
        Alert.alert('Sucesso', 'Cliente cadastrado com sucesso!');
      }

      setModalAberto(false);
      carregarClientes();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (cliente: Cliente) => {
    Alert.alert(
      'Excluir Cliente',
      `Deseja remover o cadastro de "${cliente.nome}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              const repo = new ClienteRepository(db);
              await repo.softDelete(cliente.id);
              carregarClientes();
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
      {/* Header com Voltar */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.backgroundElement }]}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Clientes</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {clientes.length} {clientes.length === 1 ? 'cliente cadastrado' : 'clientes cadastrados'}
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
            placeholder="Buscar por nome, apelido ou CPF..."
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
      ) : clientes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Users size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            {busca
              ? `Nenhum resultado corresponde a "${busca}".`
              : 'Cadastre seus clientes para registrar vendas no fiado e manter histórico.'}
          </Text>
          {!busca && (
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={abrirModalNovo}>
              <Plus size={16} color="#FFF" />
              <Text style={styles.emptyBtnText}>Cadastrar Primeiro Cliente</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={clientes}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const iniciais = item.nome
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <View style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardHeaderRow}>
                  <View style={[styles.avatar, { backgroundColor: colors.backgroundSelected }]}>
                    <Text style={[styles.avatarText, { color: colors.primary }]}>{iniciais}</Text>
                  </View>

                  <View style={styles.clientMainInfo}>
                    <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                    </Text>
                    {item.apelido && (
                      <Text style={[styles.clientNick, { color: colors.textSecondary }]}>
                        {item.apelido}
                      </Text>
                    )}
                  </View>

                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={styles.cardActionBtn}
                      onPress={() => abrirModalEditar(item)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Edit2 size={16} color={colors.primary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cardActionBtn}
                      onPress={() => confirmarExclusao(item)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Trash2 size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Linha de Detalhes */}
                <View style={[styles.detailsRow, { borderTopColor: colors.border }]}>
                  {item.documento && (
                    <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                      CPF: {formatDocument(item.documento)}
                    </Text>
                  )}

                  {item.telefone && (
                    <View style={styles.phoneBox}>
                      <Phone size={13} color={colors.textSecondary} />
                      <Text style={[styles.detailText, { color: colors.textSecondary }]}>
                        {formatPhone(item.telefone)}
                      </Text>
                    </View>
                  )}

                  {item.limiteFiadoCentavos > 0 && (
                    <View style={styles.phoneBox}>
                      <CircleDollarSign size={13} color={colors.warning} />
                      <Text style={[styles.detailText, { color: colors.warning }]}>
                        Limite Fiado: {formatCentavosToBRL(item.limiteFiadoCentavos)}
                      </Text>
                    </View>
                  )}
                </View>

                {item.endereco && (
                  <View style={styles.addressRow}>
                    <MapPin size={13} color={colors.textSecondary} />
                    <Text style={[styles.detailText, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.endereco}
                    </Text>
                  </View>
                )}

                {item.consentimentoLgpdEm && (
                  <View style={styles.lgpdBadge}>
                    <ShieldCheck size={13} color="#16A34A" />
                    <Text style={styles.lgpdBadgeText}>Consentimento LGPD Registrado</Text>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      {/* Modal Criar/Editar */}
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
                {clienteEditando ? 'Editar Cliente' : 'Novo Cliente'}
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
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome Completo *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: João Ferreira da Silva"
                placeholderTextColor={colors.textSecondary}
                value={nome}
                onChangeText={setNome}
                returnKeyType="next"
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Apelido / Nome Fantasia</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: Seu João"
                placeholderTextColor={colors.textSecondary}
                value={apelido}
                onChangeText={setApelido}
                returnKeyType="next"
              />

              <View style={styles.twoInputsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>CPF ou CNPJ</Text>
                  <TextInput
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                    placeholder="000.000.000-00"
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

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Endereço</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Rua, número, bairro..."
                placeholderTextColor={colors.textSecondary}
                value={endereco}
                onChangeText={setEndereco}
                returnKeyType="next"
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Limite de Fiado (R$)</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder="Ex: 500,00"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={limiteFiadoStr}
                onChangeText={setLimiteFiadoStr}
                returnKeyType="done"
              />

              {/* Consentimento LGPD */}
              <View style={[styles.lgpdBox, { borderColor: colors.border }]}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.lgpdTitle, { color: colors.text }]}>Consentimento LGPD</Text>
                  <Text style={[styles.lgpdSubtext, { color: colors.textSecondary }]}>
                    O cliente consentiu expressamente com o tratamento dos seus dados para faturamento.
                  </Text>
                </View>
                <Switch
                  value={consentimentoLgpd}
                  onValueChange={setConsentimentoLgpd}
                  thumbColor={consentimentoLgpd ? colors.primary : '#ccc'}
                />
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                disabled={salvando}
                onPress={salvarCliente}>
                {salvando ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFF" />
                    <Text style={styles.submitBtnText}>
                      {clienteEditando ? 'Atualizar Cliente' : 'Salvar Cliente'}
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
  clientCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
  },
  clientMainInfo: {
    flex: 1,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
  },
  clientNick: {
    fontSize: 12,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  cardActionBtn: {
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
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  lgpdBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 8,
    gap: 4,
  },
  lgpdBadgeText: {
    color: '#16A34A',
    fontSize: 11,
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
  lgpdBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  lgpdTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  lgpdSubtext: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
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
