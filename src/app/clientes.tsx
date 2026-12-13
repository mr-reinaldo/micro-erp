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
  Switch,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useDatabase } from '@/database';
import {
  ClienteRepository,
  type ClienteComResumoFiado,
} from '@/repositories/cliente.repository';
import { AuditLogRepository } from '@/repositories/audit-log.repository';
import { FileExportService } from '@/services/file-export.service';
import { autenticarOperadorLocal } from '@/components/security/app-security-gate';
import { formatDocument, isValidDocument } from '@/utils/document';
import { formatPhone, isValidPhone } from '@/utils/phone';
import { formatCentavosToBRL } from '@/utils/currency';
import { nowISO } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchToolbar } from '@/components/ui/search-toolbar';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { DocumentInput, PhoneInput, CurrencyInput } from '@/components/ui/masked-inputs';

type FiltroClientes = 'TODOS' | 'COM_FIADO';

export default function ClientesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [clientes, setClientes] = useState<ClienteComResumoFiado[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [filtro, setFiltro] = useState<FiltroClientes>('TODOS');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Criar/Editar
  const [modalAberto, setModalAberto] = useState(false);
  const [mostrarDetalhesCliente, setMostrarDetalhesCliente] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<ClienteComResumoFiado | null>(null);
  const [nome, setNome] = useState('');
  const [apelido, setApelido] = useState('');
  const [documento, setDocumento] = useState('');
  const [telefone, setTelefone] = useState('');
  const [endereco, setEndereco] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [limiteFiadoCentavos, setLimiteFiadoCentavos] = useState(0);
  const [consentimentoLgpd, setConsentimentoLgpd] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const PAGE_SIZE = 60;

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

  const carregarClientes = useCallback(async () => {
    try {
      const repo = new ClienteRepository(db);
      const lista = await repo.listarComResumoFiado({
        query: buscaDebounced,
        apenasComFiado: filtro === 'COM_FIADO',
        limit: PAGE_SIZE,
        offset: 0,
      });
      setClientes(lista);
      setHasMore(lista.length === PAGE_SIZE);
    } catch (err) {
      console.error('[Clientes] Erro ao carregar:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, buscaDebounced, filtro]);

  const carregarMaisClientes = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const repo = new ClienteRepository(db);
      const mais = await repo.listarComResumoFiado({
        query: buscaDebounced,
        apenasComFiado: filtro === 'COM_FIADO',
        limit: PAGE_SIZE,
        offset: clientes.length,
      });
      setClientes((prev) => [...prev, ...mais]);
      setHasMore(mais.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário de paginação
    } finally {
      setLoadingMore(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarClientes();
    }, [carregarClientes]),
  );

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
    setObservacoes('');
    setLimiteFiadoCentavos(0);
    setConsentimentoLgpd(false);
    setMostrarDetalhesCliente(false);
    setModalAberto(true);
  };

  const abrirModalEditar = (cliente: ClienteComResumoFiado) => {
    setClienteEditando(cliente);
    setNome(cliente.nome);
    setApelido(cliente.apelido ?? '');
    setDocumento(cliente.documento ?? '');
    setTelefone(cliente.telefone ?? '');
    setEndereco(cliente.endereco ?? '');
    setObservacoes(cliente.observacoes ?? '');
    setLimiteFiadoCentavos(cliente.limiteFiadoCentavos ?? 0);
    setConsentimentoLgpd(!!cliente.consentimentoLgpdEm);
    setMostrarDetalhesCliente(
      Boolean(
        cliente.apelido ||
          cliente.documento ||
          cliente.endereco ||
          cliente.observacoes ||
          (cliente.limiteFiadoCentavos ?? 0) > 0,
      ),
    );
    setModalAberto(true);
  };

  const salvarCliente = async () => {
    if (!nome.trim()) {
      Alert.alert('Validação', 'Informe o nome completo do cliente.');
      return;
    }
    if (documento.trim() && !isValidDocument(documento)) {
      Alert.alert('Documento Inválido', 'Confira os dígitos do CPF ou CNPJ informado.');
      return;
    }
    if (telefone.trim() && !isValidPhone(telefone)) {
      Alert.alert('Telefone Inválido', 'Informe um DDD e número de telefone válido (10 ou 11 dígitos).');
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
          observacoes: observacoes.trim() || null,
          limiteFiadoCentavos,
          consentimentoLgpdEm: consentimentoLgpd
            ? clienteEditando.consentimentoLgpdEm ?? nowISO()
            : null,
        });
      } else {
        await repo.criar({
          nome: nome.trim(),
          apelido: apelido.trim() || undefined,
          documento: documento.trim() || undefined,
          telefone: telefone.trim() || undefined,
          endereco: endereco.trim() || undefined,
          observacoes: observacoes.trim() || undefined,
          limiteFiadoCentavos,
          consentimentoLgpdEm: consentimentoLgpd ? nowISO() : undefined,
        });
      }

      setModalAberto(false);
      carregarClientes();
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = (cliente: ClienteComResumoFiado) => {
    Alert.alert('Remover Cliente', `Deseja remover o cadastro de "${cliente.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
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

  const exportarFichaLgpdCliente = async () => {
    if (!clienteEditando) return;
    try {
      const auditRepo = new AuditLogRepository(db);
      const dossie = await auditRepo.gerarPortabilidadeTitular(clienteEditando.id);
      const nomeSeguro = dossie.titular.nome.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24);
      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: `Portabilidade_LGPD_${nomeSeguro}_${dossie.titular.id}.json`,
        conteudo: JSON.stringify(dossie, null, 2),
        mimeType: 'application/json',
        tituloDialogo: `Ficha LGPD - ${dossie.titular.nome}`,
      });
    } catch (err: any) {
      Alert.alert('Erro ao exportar ficha LGPD', err.message ?? String(err));
    }
  };

  const confirmarAnonimizacaoLgpd = () => {
    if (!clienteEditando) return;
    Alert.alert(
      'Apagar Dados Pessoais do Cliente',
      `O nome, CPF, telefone e endereço de "${clienteEditando.nome}" serão apagados de vez deste celular, mantendo apenas os valores antigos das vendas para não bagunçar seu caixa. Deseja continuar?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Apagar Dados',
          style: 'destructive',
          onPress: async () => {
            const autorizado = await autenticarOperadorLocal(
              'Confirme sua identidade para apagar os dados pessoais deste cliente',
            );
            if (!autorizado) return;
            try {
              const repo = new ClienteRepository(db);
              await repo.anonimizarLGPD(clienteEditando.id);
              setModalAberto(false);
              setClienteEditando(null);
              carregarClientes();
              Alert.alert('Pronto', 'Os dados pessoais deste cliente foram apagados com segurança.');
            } catch (err: any) {
              Alert.alert('Erro ao apagar dados', err.message ?? String(err));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Clientes"
        onBack={() => router.back()}
        actionLabel="Novo"
        onAction={abrirModalNovo}
        noBorder
      />

      <View style={styles.toolbarWrap}>
        <SearchToolbar
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome, apelido, CPF ou telefone..."
        />

        <SelectInput
          compact
          leftIcon="fiado"
          value={filtro}
          options={[
            { label: 'Todos os clientes', value: 'TODOS' },
            { label: 'Com fiado em aberto', value: 'COM_FIADO' },
          ]}
          onSelect={(val) => setFiltro(val as FiltroClientes)}
        />
      </View>

      {loading ? (
        <LoadingState message="Carregando carteira de clientes..." />
      ) : clientes.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="clientes" size={32} color={colors.primary} accent={colors.accent} />}
          title={busca.trim() || filtro === 'COM_FIADO' ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
          description={
            busca.trim() || filtro === 'COM_FIADO'
              ? 'Nenhum cadastro corresponde aos filtros aplicados.'
              : "Toque em '+ Novo' lá em cima para guardar o contato e o limite de fiado dos seus clientes."
          }
        />
      ) : (
        <FlatList
          data={clientes}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMaisClientes}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const iniciais = item.nome
              .split(' ')
              .filter(Boolean)
              .map((n) => n[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();

            const temDivida = item.saldoDevedorCentavos > 0;

            return (
              <View
                style={[
                  styles.clientCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.clientTop}>
                  <View style={[styles.avatarCircle, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.avatarText, { color: colors.primary }]}>{iniciais}</Text>
                  </View>

                  <View style={styles.clientInfo}>
                    <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>
                      {item.nome}
                      {item.apelido ? ` (${item.apelido})` : ''}
                    </Text>

                    <Text style={[styles.clientSub, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.telefone
                        ? formatPhone(item.telefone)
                        : item.endereco
                        ? item.endereco
                        : 'Telefone não informado'}
                    </Text>

                    {item.documento ? null : null}
                  </View>

                  {/* Saldo Devedor à Direita (Fiel ao mockup 9 · Clientes) */}
                  <View style={styles.fiadoRightCol}>
                    {temDivida ? (
                      <>
                        <Text
                          style={[
                            styles.fiadoVal,
                            TabularNums,
                            { color: item.temParcelaVencida ? colors.danger : colors.warning },
                          ]}
                        >
                          {formatCentavosToBRL(item.saldoDevedorCentavos)}
                        </Text>
                        <Text
                          style={[
                            styles.fiadoStatus,
                            { color: item.temParcelaVencida ? colors.danger : colors.warning },
                          ]}
                        >
                          {item.temParcelaVencida ? 'vencido' : 'em aberto'}
                        </Text>
                      </>
                    ) : (
                      <Text style={[styles.fiadoStatus, { color: colors.textMuted }]}>em dia</Text>
                    )}
                  </View>
                </View>

                <View style={[styles.actionsFooter, { borderTopColor: colors.border }]}>
                  <Text style={[styles.limitLabel, TabularNums, { color: colors.textSecondary }]} numberOfLines={1}>
                    {item.limiteFiadoCentavos > 0
                      ? `Limite: ${formatCentavosToBRL(item.limiteFiadoCentavos)}`
                      : item.documento
                      ? formatDocument(item.documento)
                      : ''}
                  </Text>

                  <View style={styles.cardActions}>
                    {temDivida ? (
                      <TouchableOpacity
                        style={[styles.receivePillBtn, { backgroundColor: colors.primarySoft }]}
                        activeOpacity={0.75}
                        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                        onPress={() =>
                          router.push({ pathname: '/fiado', params: { q: item.nome } })
                        }
                      >
                        <Text style={[styles.receivePillText, { color: colors.primary }]}>Cobrar</Text>
                      </TouchableOpacity>
                    ) : null}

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
              </View>
            );
          }}
        />
      )}

      {/* Modal Criar/Editar Cliente */}
      <AppModal
        visible={modalAberto}
        onClose={() => setModalAberto(false)}
        title={clienteEditando ? 'Editar Cliente' : 'Novo Cliente'}
        subtitle="Contato e limite para vendas no fiado"
        closeOnBackdrop={false}
      >
        {/* Bloco 1: Contato Essencial */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionCardTitle, { color: colors.text }]}>
            Contato Essencial
          </Text>

          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nome Completo *</Text>
          <TextInput
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
            ]}
            placeholder="Ex: João da Silva"
            placeholderTextColor={colors.textMuted}
            value={nome}
            onChangeText={setNome}
          />

          <PhoneInput
            value={telefone}
            onChangePhone={(_limpo, formatado) => setTelefone(formatado)}
            containerStyle={{ marginBottom: 0 }}
          />
        </View>

        {/* Bloco 2: Fiado & Detalhes (opcional recolhível) */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setMostrarDetalhesCliente((v) => !v)}
          style={[
            styles.detailsToggle,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.detailsToggleText, { color: colors.text }]}>
            Fiado & Detalhes (apelido, CPF, limite, endereço)
          </Text>
          <ChevronDown
            size={16}
            color={colors.textSecondary}
            style={{ transform: [{ rotate: mostrarDetalhesCliente ? '180deg' : '0deg' }] }}
          />
        </TouchableOpacity>

        {mostrarDetalhesCliente ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Apelido / Referência
            </Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
              placeholder="Ex: João da Padaria"
              placeholderTextColor={colors.textMuted}
              value={apelido}
              onChangeText={setApelido}
            />

            <DocumentInput
              value={documento}
              onChangeDocument={(_limpo, formatado) => setDocumento(formatado)}
            />

            <CurrencyInput
              label="Limite de Crédito no Fiado"
              centavos={limiteFiadoCentavos}
              onChangeCentavos={setLimiteFiadoCentavos}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Endereço</Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border },
              ]}
              placeholder="Rua, número e bairro"
              placeholderTextColor={colors.textMuted}
              value={endereco}
              onChangeText={setEndereco}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Observações</Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border, marginBottom: 0 },
              ]}
              placeholder="Anotações internas sobre o cliente"
              placeholderTextColor={colors.textMuted}
              value={observacoes}
              onChangeText={setObservacoes}
            />
          </View>
        ) : null}

        {/* Bloco 3: Privacidade (LGPD) */}
        <View
          style={[
            styles.lgpdToggleCard,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.lgpdToggleTitle, { color: colors.text }]}>
              Privacidade (LGPD) · Autorização de contato
            </Text>
            <Text style={[styles.lgpdToggleDesc, { color: colors.textSecondary }]}>
              Confirma que o cliente concordou em deixar nome e telefone salvos para atendimento e fiado.
            </Text>
          </View>
          <Switch
            value={consentimentoLgpd}
            onValueChange={setConsentimentoLgpd}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={{ gap: 10, marginTop: 8 }}>
          <AppButton
            title={clienteEditando ? 'Salvar Alterações' : 'Cadastrar Cliente'}
            onPress={salvarCliente}
            loading={salvando}
            variant="primary"
            size="lg"
          />

          {clienteEditando ? (
            <>
              <AppButton
                title="Exportar Ficha"
                onPress={exportarFichaLgpdCliente}
                variant="secondary"
                size="md"
                icon={<AppIcon name="backup" size={16} color={colors.text} accent={colors.accent} />}
              />
              <AppButton
                title="Apagar Dados Pessoais"
                onPress={confirmarAnonimizacaoLgpd}
                variant="danger"
                size="md"
                icon={<AppIcon name="privacidade" size={16} color="#FFFFFF" accent="#FFFFFF" />}
              />
            </>
          ) : null}
        </View>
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
  clientCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  clientTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
  },
  clientInfo: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 8,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  clientSub: {
    fontSize: 12,
    marginTop: 2,
  },
  clientDoc: {
    fontSize: 11,
    marginTop: 2,
  },
  fiadoRightCol: {
    alignItems: 'flex-end',
  },
  fiadoVal: {
    fontSize: 15,
    fontWeight: '800',
  },
  fiadoStatus: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  actionsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  limitLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  receivePillBtn: {
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receivePillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  iconActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 12,
  },
  sectionCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  detailsToggleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    paddingRight: 8,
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
  lgpdToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  lgpdToggleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  lgpdToggleDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
});
