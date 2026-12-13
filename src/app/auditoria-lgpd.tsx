import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useDatabase } from '@/database';
import {
  AuditLogRepository,
  type AcaoAuditEnum,
} from '@/repositories/audit-log.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import type { AuditLog, Cliente } from '@/database/types';
import { formatDateTimeBR } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { FileExportService } from '@/services/file-export.service';
import { autenticarOperadorLocal } from '@/components/security/app-security-gate';

const PAGE_SIZE = 60;

const NOMES_CAMPOS_AMIGAVEIS: Record<string, string> = {
  nome: 'nome',
  apelido: 'apelido',
  documento: 'CPF/CNPJ',
  telefone: 'telefone',
  endereco: 'endereço',
  observacoes: 'observações',
  limiteFiadoCentavos: 'limite de fiado',
  consentimentoLgpdEm: 'autorização de contato',
  contatoNome: 'vendedor',
  chavePix: 'chave Pix',
};

function getTituloEntidadeAmigavel(tabela: string, registroId: number | null): string {
  switch (tabela) {
    case 'clientes':
      return registroId ? `Cadastro de Cliente #${registroId}` : 'Cadastro de Cliente';
    case 'fornecedores':
      return registroId ? `Fornecedor #${registroId}` : 'Cadastro de Fornecedor';
    case 'backup_completo':
    case 'backup_json':
      return 'Cópia de Segurança Completa';
    case 'vendas_csv':
      return 'Planilha de Vendas';
    case 'livro_caixa_csv':
      return 'Planilha do Caixa';
    case 'estoque_csv':
      return 'Lista de Produtos';
    case 'portabilidade_lgpd':
      return registroId ? `Ficha do Cliente #${registroId}` : 'Ficha do Cliente';
    default:
      return tabela.replace(/_/g, ' ');
  }
}

function getResumoEventoAmigavel(item: AuditLog): string {
  if (!item.dadosAlterados) {
    if (item.acao === 'INSERT') return 'Novo cadastro salvo no celular.';
    if (item.acao === 'UPDATE') return 'Informações atualizadas.';
    if (item.acao === 'DELETE') return 'Cadastro removido.';
    return 'Arquivo salvo pelo lojista.';
  }

  try {
    const parsed = JSON.parse(item.dadosAlterados) as Record<string, unknown>;

    if (parsed.anonimizado || (item.acao === 'DELETE' && item.tabela === 'clientes')) {
      return 'Dados pessoais apagados a pedido do cliente (histórico de vendas mantido).';
    }

    if (item.acao === 'DELETE') {
      return 'Cadastro removido da lista ativa.';
    }

    if (item.tabela === 'backup_completo') {
      if (parsed.restauradoEm || parsed.totalRestaurado !== undefined) {
        const qtd = Number(parsed.totalRestaurado ?? 0).toLocaleString('pt-BR');
        return `Cópia de segurança recuperada com ${qtd} registros.`;
      }
      const qtd = Number(parsed.totalRegistros ?? 0).toLocaleString('pt-BR');
      return `Cópia de segurança salva com ${qtd} registros.`;
    }

    if (item.acao === 'EXPORT') {
      if (parsed.totalRegistros !== undefined) {
        return `Planilha gerada com ${Number(parsed.totalRegistros).toLocaleString('pt-BR')} itens.`;
      }
      if (parsed.titularNome) {
        return `Ficha completa gerada para ${String(parsed.titularNome)}.`;
      }
      return 'Arquivo gerado para conferência ou envio.';
    }

    if (item.acao === 'UPDATE' && Array.isArray(parsed.camposAtualizados)) {
      const traduzidos = parsed.camposAtualizados
        .map((c) => NOMES_CAMPOS_AMIGAVEIS[String(c)] ?? String(c))
        .join(', ');
      return traduzidos
        ? `Dados atualizados: ${traduzidos}.`
        : 'Informações do cadastro atualizadas.';
    }

    if (item.acao === 'INSERT') {
      if (parsed.nome) {
        return `"${String(parsed.nome)}" foi cadastrado no celular.`;
      }
      if (parsed.consentimento === true) {
        return 'Cadastro registrado com autorização de contato.';
      }
      return 'Novo cadastro registrado no celular.';
    }

    return 'Operação registrada no histórico.';
  } catch {
    return 'Operação registrada no histórico.';
  }
}

export default function AuditoriaLgpdScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filtroTabela, setFiltroTabela] = useState<string>('');
  const [filtroAcao, setFiltroAcao] = useState<string>('');
  const [filtroAberto, setFiltroAberto] = useState<'TABELA' | 'ACAO' | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalPortabilidadeAberto, setModalPortabilidadeAberto] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<number | null>(null);
  const [exportandoPortabilidade, setExportandoPortabilidade] = useState(false);

  const carregarInicial = useCallback(async () => {
    try {
      const repo = new AuditLogRepository(db);
      const cliRepo = new ClienteRepository(db);

      const tabelaParam = filtroTabela || undefined;
      const acaoParam = (filtroAcao || undefined) as AcaoAuditEnum | undefined;

      const [primeiraPagina, total, listaClientes] = await Promise.all([
        repo.listar({ tabela: tabelaParam, acao: acaoParam, limit: PAGE_SIZE, offset: 0 }),
        repo.contarTotal({ tabela: tabelaParam, acao: acaoParam }),
        cliRepo.listar({ limit: 400 }),
      ]);

      setLogs(primeiraPagina);
      setTotalLogs(total);
      setHasMore(primeiraPagina.length < total);
      setClientes(listaClientes);
    } catch (err) {
      console.error('[AuditoriaLGPD] Erro ao carregar trilha:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, filtroTabela, filtroAcao]);

  useFocusEffect(
    useCallback(() => {
      carregarInicial();
    }, [carregarInicial]),
  );

  const carregarMais = async () => {
    if (!hasMore || loadingMore || loading) return;
    try {
      setLoadingMore(true);
      const repo = new AuditLogRepository(db);
      const proxima = await repo.listar({
        tabela: filtroTabela || undefined,
        acao: (filtroAcao || undefined) as AcaoAuditEnum | undefined,
        limit: PAGE_SIZE,
        offset: logs.length,
      });
      const combinados = [...logs, ...proxima];
      setLogs(combinados);
      setHasMore(combinados.length < totalLogs && proxima.length === PAGE_SIZE);
    } catch {
      // ignora erro secundário de paginação
    } finally {
      setLoadingMore(false);
    }
  };

  const exportarPortabilidadeTitular = async () => {
    if (!clienteSelecionadoId) {
      Alert.alert('Validação', 'Selecione um cliente cadastrado.');
      return;
    }
    const autorizado = await autenticarOperadorLocal(
      'Confirme sua identidade para exportar a ficha de dados do cliente',
    );
    if (!autorizado) return;
    try {
      setExportandoPortabilidade(true);
      const repo = new AuditLogRepository(db);
      const dossie = await repo.gerarPortabilidadeTitular(clienteSelecionadoId);
      const nomeSeguro = dossie.titular.nome.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24);

      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: `Portabilidade_LGPD_${nomeSeguro}_${dossie.titular.id}.json`,
        conteudo: JSON.stringify(dossie, null, 2),
        mimeType: 'application/json',
        tituloDialogo: `Ficha LGPD - ${dossie.titular.nome}`,
      });

      setModalPortabilidadeAberto(false);
      carregarInicial();
    } catch (err: any) {
      Alert.alert('Erro ao exportar portabilidade', err.message ?? String(err));
    } finally {
      setExportandoPortabilidade(false);
    }
  };

  const getAcaoBadge = (acao: string) => {
    switch (acao) {
      case 'INSERT':
        return { label: 'Novo', bg: colors.successSoft, text: colors.success };
      case 'UPDATE':
        return { label: 'Editado', bg: colors.primarySoft, text: colors.primary };
      case 'DELETE':
        return { label: 'Apagado', bg: colors.dangerSoft, text: colors.danger };
      case 'EXPORT':
      default:
        return { label: 'Arquivo Salvo', bg: colors.warningSoft, text: colors.warning };
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Privacidade"
        onBack={() => router.back()}
        actionLabel="Ficha"
        actionIcon="backup"
        onAction={() => setModalPortabilidadeAberto(true)}
        noBorder
      />

      <View style={styles.filtersRow}>
        <View style={filtroAberto === 'TABELA' ? styles.filterExpanded : styles.filterHalf}>
          <SelectInput
            compact
            leftIcon="filtrar"
            value={filtroTabela}
            isOpen={filtroAberto === 'TABELA'}
            onOpenChange={(open) => setFiltroAberto(open ? 'TABELA' : null)}
            options={[
              { label: 'Tudo', value: '' },
              { label: 'Clientes', value: 'clientes' },
              { label: 'Fornecedores', value: 'fornecedores' },
              { label: 'Cópias de Segurança', value: 'backup_completo' },
              { label: 'Planilhas Geradas', value: 'vendas_csv' },
            ]}
            onSelect={(v) => setFiltroTabela(String(v))}
          />
        </View>
        <View style={filtroAberto === 'ACAO' ? styles.filterExpanded : styles.filterHalf}>
          <SelectInput
            compact
            leftIcon="auditoria"
            value={filtroAcao}
            isOpen={filtroAberto === 'ACAO'}
            onOpenChange={(open) => setFiltroAberto(open ? 'ACAO' : null)}
            options={[
              { label: 'Todos os tipos', value: '' },
              { label: 'Novos cadastros', value: 'INSERT' },
              { label: 'Alterações', value: 'UPDATE' },
              { label: 'Dados apagados', value: 'DELETE' },
              { label: 'Arquivos salvos', value: 'EXPORT' },
            ]}
            onSelect={(v) => setFiltroAcao(String(v))}
          />
        </View>
      </View>

      {loading ? (
        <LoadingState message="Carregando histórico..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<AppIcon name="auditoria" size={32} color={colors.primary} accent={colors.accent} />}
          title="Nenhum registro por enquanto"
          description="Sempre que um cliente é cadastrado, editado, apagado ou quando você salva uma cópia de segurança, fica anotado aqui."
        />
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => String(item.id)}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                carregarInicial();
              }}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 28 }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const badge = getAcaoBadge(item.acao);
            return (
              <View
                style={[
                  styles.logCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  Shadows.card,
                ]}
              >
                <View style={styles.logHeader}>
                  <View style={styles.logLeft}>
                    <Text style={[styles.logTable, { color: colors.text }]} numberOfLines={1}>
                      {getTituloEntidadeAmigavel(item.tabela, item.registroId)}
                    </Text>
                    <Text style={[styles.logDate, { color: colors.textSecondary }]} numberOfLines={1}>
                      {getResumoEventoAmigavel(item)}
                    </Text>
                    <Text style={[styles.logDate, TabularNums, { color: colors.textMuted, marginTop: 3 }]}>
                      {formatDateTimeBR(item.createdAt)}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.text }]} numberOfLines={1}>
                      {badge.label}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      <AppModal
        visible={modalPortabilidadeAberto}
        onClose={() => setModalPortabilidadeAberto(false)}
        title="Baixar Ficha do Cliente"
        subtitle="Gere um arquivo com tudo que você anotou de um cliente"
      >
        <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
          Se algum cliente pedir uma cópia dos dados dele (cadastro, compras e fiado), escolha o nome abaixo para gerar e enviar o arquivo.
        </Text>

        {clientes.length === 0 ? (
          <Text style={[styles.modalDesc, { color: colors.warning, fontWeight: '700' }]}>
            Você ainda não tem clientes cadastrados.
          </Text>
        ) : (
          <>
            <SelectInput
              label="Qual cliente?"
              required
              searchable
              leftIcon="clientes"
              value={clienteSelecionadoId ?? ''}
              options={clientes.map((c) => ({
                label: c.nome,
                value: c.id,
                subtitle: c.documento ? `CPF/CNPJ: ${c.documento}` : 'Sem CPF informado',
              }))}
              onSelect={(v) => setClienteSelecionadoId(Number(v))}
            />

            <AppButton
              title="Exportar Ficha"
              onPress={exportarPortabilidadeTitular}
              loading={exportandoPortabilidade}
              variant="primary"
              size="lg"
            />
          </>
        )}
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  filterHalf: {
    flex: 1,
    minWidth: '45%',
  },
  filterExpanded: {
    width: '100%',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    gap: 10,
  },
  logCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  logLeft: {
    flex: 1,
  },
  logTable: {
    fontSize: 14,
    fontWeight: '800',
  },
  logDate: {
    fontSize: 12,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  logPayload: {
    marginTop: 10,
    padding: 9,
    borderRadius: Radius.sm,
    fontSize: 12,
    lineHeight: 17,
  },
  modalDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
});
