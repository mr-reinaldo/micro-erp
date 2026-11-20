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
  Search,
  Users,
  ShieldCheck,
  Phone,
  Plus,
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
import { formatCentavosToBRL } from '@/utils/currency';
import { nowISO } from '@/utils/date';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { DocumentInput, PhoneInput, CurrencyInput } from '@/components/ui/masked-inputs';

export default function ClientesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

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
  const [limiteFiadoCentavos, setLimiteFiadoCentavos] = useState(0);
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
    setLimiteFiadoCentavos(0);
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
    setLimiteFiadoCentavos(cliente.limiteFiadoCentavos ?? 0);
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

      if (clienteEditando) {
        await repo.atualizar(clienteEditando.id, {
          nome: nome.trim(),
          apelido: apelido.trim() || null,
          documento: documento.trim() || null,
          telefone: telefone.trim() || null,
          endereco: endereco.trim() || null,
          limiteFiadoCentavos: limiteFiadoCentavos,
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
          limiteFiadoCentavos: limiteFiadoCentavos,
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
    Alert.alert('Excluir Cliente', `Deseja remover o cadastro de "${cliente.nome}"?`, [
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
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 4 }]}>
      {/* Header com Voltar e Ação */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.backgroundElement }]}
          activeOpacity={0.7}
          onPress={() => router.back()}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Clientes</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            {clientes.length} {clientes.length === 1 ? 'cadastrado' : 'cadastrados'}
          </Text>
        </View>

        {clientes.length > 0 ? (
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
            placeholder="Buscar por nome, apelido ou CPF..."
            placeholderTextColor={colors.textSecondary}
            value={busca}
            onChangeText={setBusca}
          />
        </View>
      </View>

      {/* Lista / Empty State */}
      {loading ? (
        <LoadingState message="Carregando clientes..." />
      ) : clientes.length === 0 ? (
        <EmptyState
          icon={<Users size={36} color={colors.primary} />}
          title="Nenhum cliente cadastrado"
          description="Cadastre clientes para gerenciar limites de fiado e manter histórico de vendas."
          actionTitle="Cadastrar Cliente"
          actionIcon={<Plus size={18} color="#FFFFFF" strokeWidth={2.2} />}
          onAction={abrirModalNovo}
        />
      ) : (
        <FlatList
          data={clientes}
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
          renderItem={({ item }) => {
            const iniciais = item.nome
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <View
                style={[
                  styles.clientCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.clientTop}>
                  <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                    <Text style={styles.avatarText}>{iniciais}</Text>
                  </View>

                  <View style={styles.clientInfo}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>
                        {item.nome}
                      </Text>
                      {item.apelido ? (
                        <Text style={[styles.clientApelido, { color: colors.textSecondary }]}>
                          ({item.apelido})
                        </Text>
                      ) : null}
                    </View>

                    {item.documento ? (
                      <Text style={[styles.clientDoc, { color: colors.textSecondary }]}>
                        {formatDocument(item.documento)}
                      </Text>
                    ) : null}

                    {item.telefone ? (
                      <View style={styles.phoneRow}>
                        <Phone size={12} color={colors.primary} />
                        <Text style={[styles.clientPhone, { color: colors.textSecondary }]}>
                          {formatPhone(item.telefone)}
                        </Text>
                      </View>
                    ) : null}

                    {item.endereco ? (
                      <View style={styles.phoneRow}>
                        <MapPin size={12} color={colors.textSecondary} />
                        <Text style={[styles.clientPhone, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.endereco}
                        </Text>
                      </View>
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

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.clientBottom}>
                  <View style={styles.fiadoBox}>
                    <CircleDollarSign size={14} color={colors.primary} />
                    <Text style={[styles.fiadoLabel, { color: colors.textSecondary }]}>
                      Limite Fiado:
                    </Text>
                    <Text style={[styles.fiadoValue, { color: colors.text }]}>
                      {item.limiteFiadoCentavos > 0
                        ? formatCentavosToBRL(item.limiteFiadoCentavos)
                        : 'Sem limite'}
                    </Text>
                  </View>

                  {item.consentimentoLgpdEm ? (
                    <View style={styles.lgpdBadge}>
                      <ShieldCheck size={13} color="#16A34A" />
                      <Text style={styles.lgpdText}>LGPD OK</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Modal Criar/Editar com AppModal para respeitar os botões do Android */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={clienteEditando ? 'Editar Cliente' : 'Novo Cliente'}
        subtitle="Informações para emissão e cobrança"
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Nome Completo *</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: João da Silva"
          placeholderTextColor={colors.textSecondary}
          value={nome}
          onChangeText={setNome}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Apelido / Nome Curto</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: João da Oficina"
          placeholderTextColor={colors.textSecondary}
          value={apelido}
          onChangeText={setApelido}
        />

        <DocumentInput
          value={documento}
          onChangeDocument={(limpo) => setDocumento(limpo)}
        />

        <PhoneInput
          value={telefone}
          onChangePhone={(limpo) => setTelefone(limpo)}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Endereço Completo</Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          placeholder="Ex: Rua das Flores, 123 - Centro"
          placeholderTextColor={colors.textSecondary}
          value={endereco}
          onChangeText={setEndereco}
        />

        <CurrencyInput
          label="Limite de Fiado / Crédito"
          centavos={limiteFiadoCentavos}
          onChangeCentavos={setLimiteFiadoCentavos}
        />

        <View style={[styles.lgpdToggleRow, { backgroundColor: colors.backgroundElement }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[styles.lgpdToggleTitle, { color: colors.text }]}>
              Termo LGPD Aceito
            </Text>
            <Text style={[styles.lgpdToggleDesc, { color: colors.textSecondary }]}>
              Cliente autorizou salvar dados cadastrais neste dispositivo.
            </Text>
          </View>
          <Switch
            value={consentimentoLgpd}
            onValueChange={setConsentimentoLgpd}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={styles.modalActions}>
          <AppButton
            title={clienteEditando ? 'Atualizar Cliente' : 'Cadastrar Cliente'}
            onPress={salvarCliente}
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
  clientCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  clientTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  clientInfo: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 6,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
  },
  clientApelido: {
    fontSize: 13,
    fontWeight: '500',
  },
  clientDoc: {
    fontSize: 12,
    marginTop: 2,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  clientPhone: {
    fontSize: 12,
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
  clientBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fiadoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fiadoLabel: {
    fontSize: 12,
  },
  fiadoValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  lgpdBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  lgpdText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16A34A',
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
  lgpdToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  lgpdToggleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  lgpdToggleDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  modalActions: {
    marginTop: 4,
  },
});
