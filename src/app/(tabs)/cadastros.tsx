import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronRight, Moon, Smartphone, Sun } from 'lucide-react-native';
import { isNull, sql } from 'drizzle-orm';
import { useDatabase, useSQLite } from '@/database';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { FornecedorRepository } from '@/repositories/fornecedor.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { VendaRepository } from '@/repositories/venda.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import { OrdemServicoRepository } from '@/repositories/ordem-servico.repository';
import { auditLog, servicos as servicosTable } from '@/database/schema';
import { gerarCsvVendas, gerarCsvLivroCaixa, gerarCsvEstoque } from '@/utils/csv';
import { nowISO } from '@/utils/date';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { AppModal } from '@/components/ui/app-modal';
import { AppButton } from '@/components/ui/app-button';
import { ScalePressable } from '@/components/ui/animated-primitives';
import { AppSettingsService } from '@/services/app-settings.service';
import { StressSeedService } from '@/services/stress-seed.service';
import { BackupService, type RawSqliteAdapter } from '@/services/backup.service';
import { FileExportService } from '@/services/file-export.service';
import { UpdateService, obterVersaoInstalada } from '@/services/update.service';
import { NotificationService } from '@/services/notification.service';
import { autenticarOperadorLocal } from '@/components/security/app-security-gate';

interface HubItemProps {
  icon: IconName;
  title: string;
  subtitle: string;
  badgeText?: string;
  badgeVariant?: 'warning' | 'neutral' | 'primary';
  destructive?: boolean;
  loading?: boolean;
  onPress: () => void;
  isLast?: boolean;
}

function HubRow({
  icon,
  title,
  subtitle,
  badgeText,
  badgeVariant = 'neutral',
  destructive = false,
  loading = false,
  onPress,
  isLast = false,
}: HubItemProps) {
  const { colors } = useAppTheme();

  const badgeColors =
    badgeVariant === 'warning'
      ? { bg: colors.warningSoft, text: colors.warning, border: colors.warningBorder }
      : badgeVariant === 'primary'
      ? { bg: colors.primarySoft, text: colors.primary, border: colors.primaryBorder }
      : { bg: colors.backgroundElement, text: colors.textSecondary, border: colors.border };

  return (
    <>
      <ScalePressable
        activeScale={0.985}
        style={styles.navRow}
        onPress={onPress}
        disabled={loading}
      >
        <View
          style={[
            styles.navIconBox,
            { backgroundColor: destructive ? colors.dangerSoft : colors.primarySoft },
          ]}
        >
          <AppIcon
            name={icon}
            size={20}
            color={destructive ? colors.danger : colors.primary}
            accent={destructive ? colors.danger : colors.accent}
          />
        </View>

        <View style={styles.navInfo}>
          <Text
            style={[styles.navTitle, { color: destructive ? colors.danger : colors.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text style={[styles.navDesc, { color: colors.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : badgeText ? (
          <View
            style={[
              styles.rowBadge,
              { backgroundColor: badgeColors.bg, borderColor: badgeColors.border },
            ]}
          >
            <Text style={[styles.rowBadgeText, { color: badgeColors.text }]}>{badgeText}</Text>
          </View>
        ) : null}

        {!loading ? <ChevronRight size={17} color={colors.textMuted} /> : null}
      </ScalePressable>
      {!isLast ? <View style={[styles.rowDivider, { backgroundColor: colors.border }]} /> : null}
    </>
  );
}

export default function GestaoHubScreen() {
  const db = useDatabase();
  const sqlite = useSQLite();
  const router = useRouter();
  const { themeMode, setThemeMode, colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();

  const [totalClientes, setTotalClientes] = useState(0);
  const [totalServicos, setTotalServicos] = useState(0);
  const [totalCategorias, setTotalCategorias] = useState(0);
  const [totalFornecedores, setTotalFornecedores] = useState(0);
  const [qtdFiadosAbertos, setQtdFiadosAbertos] = useState(0);
  const [qtdClientesDevedores, setQtdClientesDevedores] = useState(0);
  const [qtdContasPagarAbertas, setQtdContasPagarAbertas] = useState(0);
  const [qtdOsAtivas, setQtdOsAtivas] = useState(0);
  const [nomeLoja, setNomeLoja] = useState<string>('');
  const [temAtualizacao, setTemAtualizacao] = useState(false);
  const versaoApp = obterVersaoInstalada();

  const [modalRestaurarVisivel, setModalRestaurarVisivel] = useState(false);
  const [jsonImportacao, setJsonImportacao] = useState('');
  const [nomeArquivoSelecionado, setNomeArquivoSelecionado] = useState<string>('');
  const [mostrarCampoManual, setMostrarCampoManual] = useState(false);
  const [mostrarOpcoesTeste, setMostrarOpcoesTeste] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const [gerandoCarga, setGerandoCarga] = useState(false);
  const [exportandoLabel, setExportandoLabel] = useState<string | null>(null);

  const makeAdapter = useCallback(
    (): RawSqliteAdapter => ({
      execSql: (s) => sqlite.execSync(s),
      queryAll: <T = Record<string, unknown>>(s: string) => sqlite.getAllSync(s) as T[],
    }),
    [sqlite],
  );

  const carregarTotais = useCallback(async () => {
    try {
      const cliRepo = new ClienteRepository(db);
      const fornRepo = new FornecedorRepository(db);
      const catRepo = new CategoriaRepository(db);
      const crRepo = new ContaReceberRepository(db);
      const cpRepo = new ContaPagarRepository(db);
      const osRepo = new OrdemServicoRepository(db);

      const [
        qtdClis,
        srvCountRes,
        cats,
        qtdForns,
        resumoCr,
        resumoCp,
        resumoOs,
        perfil,
      ] = await Promise.all([
        cliRepo.contarAtivos(),
        db
          .select({ total: sql<number>`count(${servicosTable.id})` })
          .from(servicosTable)
          .where(isNull(servicosTable.deletedAt)),
        catRepo.listar(),
        fornRepo.contarAtivos(),
        crRepo.obterResumoAberto(),
        cpRepo.obterResumoAberto(),
        osRepo.contarResumo(),
        AppSettingsService.getAuthUser(),
      ]);

      setTotalClientes(qtdClis);
      setTotalServicos(Number(srvCountRes[0]?.total ?? 0));
      setTotalCategorias(cats.length);
      setTotalFornecedores(qtdForns);
      setQtdFiadosAbertos(resumoCr.qtdParcelasAbertas);
      setQtdClientesDevedores(resumoCr.qtdClientesDevedores);
      setQtdContasPagarAbertas(resumoCp.qtdAbertas);
      setQtdOsAtivas(resumoOs.ativas);
      setNomeLoja(perfil?.nomeFantasia || perfil?.nome || '');
    } catch (err) {
      console.error('[GestaoHub] Erro ao carregar contadores:', err);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      carregarTotais();
      UpdateService.verificarSilenciosamente24h().then((res) => {
        setTemAtualizacao(Boolean(res?.atualizacaoDisponivel));
      });
    }, [carregarTotais]),
  );

  const executarCargaMassivaAction = () => {
    if (gerandoCarga) return;
    Alert.alert(
      'Gerar Carga Massiva de Estresse',
      'Isso substituirá a base atual por ~27.000 registros aleatórios realistas (1.800 produtos, 700 clientes, 220 fornecedores, 3.200 registros de vendas/O.S., Kardex, fiado, contas e livro-caixa). Deseja continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Popular Banco',
          onPress: async () => {
            try {
              setGerandoCarga(true);
              const res = StressSeedService.executarCargaMassiva({
                execSql: (s) => sqlite.execSync(s),
              });
              await AppSettingsService.setAuthUser({
                id: 'local-stress-seed',
                nome: 'Marina Oliveira',
                nomeFantasia: 'Empório & Assistência Tinta & Brasa',
                documentoLoja: '11222333000181',
                telefoneLoja: '11987654321',
                email: 'contato@tintaebrasa.com.br',
                provedor: 'LOCAL',
                criadoEm: nowISO(),
              });
              await carregarTotais();
              Alert.alert(
                'Carga Massiva Concluída!',
                `${res.totais.totalGeral.toLocaleString('pt-BR')} registros inseridos em ${res.duracaoMs} ms:\n\n` +
                  `• ${res.totais.produtos} produtos & ${res.totais.servicos} serviços\n` +
                  `• ${res.totais.clientes} clientes & ${res.totais.fornecedores} fornecedores\n` +
                  `• ${res.totais.vendasEOs} vendas/O.S. (${res.totais.itensVendaOs} itens)\n` +
                  `• ${res.totais.movimentacoesKardex} mov. Kardex & ${res.totais.livroCaixa} lanç. caixa\n` +
                  `• ${res.totais.contasReceber} parcelas fiado & ${res.totais.contasPagar} contas a pagar`,
              );
            } catch (err: any) {
              Alert.alert('Erro na carga massiva', err.message ?? String(err));
            } finally {
              setGerandoCarga(false);
            }
          },
        },
      ],
    );
  };

  const limparBaseOperacionalAction = () => {
    Alert.alert(
      'Apagar Tudo e Começar do Zero',
      'Tem certeza que deseja apagar todas as vendas, produtos, clientes, contas e anotações do caixa? Se quiser guardar seus dados antes, salve uma Cópia de Segurança primeiro.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Apagar Tudo',
          style: 'destructive',
          onPress: async () => {
            const autorizado = await autenticarOperadorLocal(
              'Confirme sua identidade para apagar todos os dados do app',
            );
            if (!autorizado) return;
            try {
              StressSeedService.limparTudo({ execSql: (s) => sqlite.execSync(s) });
              await AppSettingsService.setAuthUser(null);
              await AppSettingsService.setOnboardingCompleted(false);
              await AppSettingsService.setTermosAceite(null);
              await carregarTotais();
              router.replace('/onboarding');
            } catch (err: any) {
              Alert.alert('Erro ao apagar dados', err.message ?? String(err));
            }
          },
        },
      ],
    );
  };

  const registrarExportacaoAudit = async (tipoExportacao: string, totalRegistros: number) => {
    try {
      await db.insert(auditLog).values({
        tabela: tipoExportacao,
        registroId: null,
        acao: 'EXPORT',
        dadosAlterados: JSON.stringify({ totalRegistros, exportadoEm: nowISO() }),
        createdAt: nowISO(),
      });
    } catch {
      // fallback seguro
    }
  };

  const exportarBackupCompleto = async () => {
    if (exportandoLabel) return;
    const autorizado = await autenticarOperadorLocal(
      'Confirme sua identidade para exportar a cópia de segurança',
    );
    if (!autorizado) return;
    try {
      setExportandoLabel('backup');
      const { json, nomeArquivoSugerido } = BackupService.exportarSnapshotCompleto(
        makeAdapter(),
        nomeLoja || undefined,
      );

      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: nomeArquivoSugerido,
        conteudo: json,
        mimeType: 'application/json',
        tituloDialogo: `Backup Completo Micro ERP (${nomeArquivoSugerido})`,
      });

      await AppSettingsService.registrarBackupRealizado(nowISO());
      NotificationService.sincronizarAgendamentosLocais(db).catch(() => {});
      await carregarTotais();
    } catch (err: any) {
      Alert.alert('Erro ao exportar backup', err.message ?? String(err));
    } finally {
      setExportandoLabel(null);
    }
  };

  const escolherArquivoBackupDoAparelho = async () => {
    try {
      const arquivo = await FileExportService.selecionarArquivoJson();
      if (!arquivo) return;
      setNomeArquivoSelecionado(arquivo.nome);
      setJsonImportacao(arquivo.conteudo);
    } catch (err: any) {
      Alert.alert('Seleção de Arquivo', err.message ?? String(err));
    }
  };

  const confirmarRestauracaoBackup = async () => {
    if (!jsonImportacao.trim()) {
      Alert.alert(
        'Escolha o Arquivo',
        'Toque em "Escolher Arquivo Salvo no Celular" para selecionar sua cópia de segurança.',
      );
      return;
    }

    Alert.alert(
      'Recuperar Cópia de Segurança',
      'Os dados atuais deste celular serão substituídos pelos dados salvos nessa cópia. Deseja continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Recuperar Dados',
          style: 'destructive',
          onPress: async () => {
            const autorizado = await autenticarOperadorLocal(
              'Confirme sua identidade para restaurar o backup',
            );
            if (!autorizado) return;
            try {
              setRestaurando(true);
              const res = BackupService.restaurarSnapshotCompleto(makeAdapter(), jsonImportacao);
              setModalRestaurarVisivel(false);
              setJsonImportacao('');
              setNomeArquivoSelecionado('');
              setMostrarCampoManual(false);
              await carregarTotais();
              Alert.alert(
                'Dados Recuperados!',
                `${res.totalRestaurado.toLocaleString('pt-BR')} registros voltaram para o seu celular com sucesso.`,
              );
            } catch (err: any) {
              Alert.alert('Não foi possível recuperar', err.message ?? String(err));
            } finally {
              setRestaurando(false);
            }
          },
        },
      ],
    );
  };

  const exportarCsvVendasAction = async () => {
    if (exportandoLabel) return;
    const autorizado = await autenticarOperadorLocal(
      'Confirme sua identidade para exportar a planilha de vendas',
    );
    if (!autorizado) return;
    try {
      setExportandoLabel('vendas');
      const vendaRepo = new VendaRepository(db);
      const vendas = await vendaRepo.listarHistorico({ limit: 5000 });
      if (vendas.length === 0) {
        Alert.alert('Aviso', 'Não há vendas registradas para exportar.');
        return;
      }
      const csv = gerarCsvVendas(
        vendas.map((v) => ({
          codigoRegistro: v.codigoRegistro,
          createdAt: v.createdAt,
          clienteNome: v.clienteNome,
          meioPagamentoNome: v.meioPagamentoNome,
          valorTotalCentavos: v.valorTotalCentavos,
          taxaMaquininhaCentavos: v.taxaMaquininhaCentavos,
          valorLiquidoCentavos: v.valorLiquidoCentavos,
          status: v.status,
        })),
      );
      await registrarExportacaoAudit('vendas_csv', vendas.length);
      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: `Relatorio_Vendas_${nowISO().slice(0, 10)}.csv`,
        conteudo: csv,
        mimeType: 'text/csv',
        tituloDialogo: 'Planilha de Vendas (CSV)',
      });
      await carregarTotais();
    } catch (err: any) {
      Alert.alert('Erro ao exportar vendas', err.message ?? String(err));
    } finally {
      setExportandoLabel(null);
    }
  };

  const exportarCsvCaixaAction = async () => {
    if (exportandoLabel) return;
    const autorizado = await autenticarOperadorLocal(
      'Confirme sua identidade para exportar a planilha do caixa',
    );
    if (!autorizado) return;
    try {
      setExportandoLabel('caixa');
      const caixaRepo = new CaixaRepository(db);
      const lancamentos = await caixaRepo.listar({ limit: 8000 });
      if (lancamentos.length === 0) {
        Alert.alert('Aviso', 'Não há lançamentos de caixa para exportar.');
        return;
      }
      const csv = gerarCsvLivroCaixa(lancamentos);
      await registrarExportacaoAudit('livro_caixa_csv', lancamentos.length);
      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: `Livro_Caixa_${nowISO().slice(0, 10)}.csv`,
        conteudo: csv,
        mimeType: 'text/csv',
        tituloDialogo: 'Extrato do Livro-Caixa (CSV)',
      });
      await carregarTotais();
    } catch (err: any) {
      Alert.alert('Erro ao exportar livro-caixa', err.message ?? String(err));
    } finally {
      setExportandoLabel(null);
    }
  };

  const exportarCsvEstoqueAction = async () => {
    if (exportandoLabel) return;
    const autorizado = await autenticarOperadorLocal(
      'Confirme sua identidade para exportar a planilha de produtos',
    );
    if (!autorizado) return;
    try {
      setExportandoLabel('estoque');
      const prodRepo = new ProdutoRepository(db);
      const prods = await prodRepo.listar({ limit: 8000 });
      if (prods.length === 0) {
        Alert.alert('Aviso', 'Não há produtos no catálogo para exportar.');
        return;
      }
      const csv = gerarCsvEstoque(prods);
      await registrarExportacaoAudit('estoque_csv', prods.length);
      await FileExportService.compartilharArquivoTexto({
        nomeArquivo: `Estoque_Catalogo_${nowISO().slice(0, 10)}.csv`,
        conteudo: csv,
        mimeType: 'text/csv',
        tituloDialogo: 'Catálogo de Estoque (CSV)',
      });
      await carregarTotais();
    } catch (err: any) {
      Alert.alert('Erro ao exportar estoque', err.message ?? String(err));
    } finally {
      setExportandoLabel(null);
    }
  };

  return (
    <View style={[styles.rootContainer, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Mais"
        subtitle={nomeLoja || undefined}
        noBorder
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: tabBottomInset + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Seletor Direto de Tema: Claro / Escuro / Automático */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Aparência
        </Text>
        <View
          style={[
            styles.themeBar,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          {(
            [
              { key: 'light', label: 'Claro', Icon: Sun },
              { key: 'dark', label: 'Escuro', Icon: Moon },
              { key: 'system', label: 'Automático', Icon: Smartphone },
            ] as const
          ).map(({ key, label, Icon }) => {
            const ativo = themeMode === key;
            return (
              <ScalePressable
                key={key}
                containerStyle={{ flex: 1 }}
                activeScale={0.96}
                onPress={() => setThemeMode(key)}
                style={[
                  styles.themeSegmentBtn,
                  {
                    backgroundColor: ativo ? colors.primary : 'transparent',
                  },
                ]}
              >
                <Icon
                  size={15}
                  color={ativo ? colors.onPrimary : colors.textSecondary}
                  strokeWidth={2.2}
                />
                <Text
                  style={[
                    styles.themeSegmentText,
                    { color: ativo ? colors.onPrimary : colors.text },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {label}
                </Text>
              </ScalePressable>
            );
          })}
        </View>

        {/* Atalho Rápido de Meu Negócio & Senha */}
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="configuracoes"
            title="Meu Negócio & Senha"
            subtitle={nomeLoja || 'Nome da loja e bloqueio por digital'}
            onPress={() => router.push('/auth-perfil')}
            isLast
          />
        </View>

        {/* Seção 1: Financeiro e Serviços */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Financeiro & Serviços
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="financeiro"
            title="Declaração do MEI"
            subtitle="Resumo anual de vendas e serviços"
            onPress={() => router.push('/resumo-mei')}
          />
          <HubRow
            icon="ordem-servico"
            title="Ordens de Serviço"
            subtitle="Orçamentos e consertos"
            badgeText={qtdOsAtivas > 0 ? String(qtdOsAtivas) : undefined}
            badgeVariant="primary"
            onPress={() => router.push('/ordens-servico')}
          />
          <HubRow
            icon="fiado"
            title="Fiado"
            subtitle="Valores a receber de clientes"
            badgeText={qtdFiadosAbertos > 0 ? String(qtdFiadosAbertos) : undefined}
            badgeVariant="warning"
            onPress={() => router.push('/fiado')}
          />
          <HubRow
            icon="contas-pagar"
            title="Contas a Pagar"
            subtitle="Aluguel, luz, DAS e boletos"
            badgeText={qtdContasPagarAbertas > 0 ? String(qtdContasPagarAbertas) : undefined}
            badgeVariant="warning"
            onPress={() => router.push('/contas-pagar')}
          />
          <HubRow
            icon="meios-pagamento"
            title="Formas de Pagamento"
            subtitle="Pix, cartões, dinheiro e taxas"
            onPress={() => router.push('/pagamentos')}
            isLast
          />
        </View>

        {/* Seção 2: Cadastros */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Cadastros</Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="clientes"
            title="Clientes"
            subtitle={`${totalClientes.toLocaleString('pt-BR')} cadastrados`}
            badgeText={qtdClientesDevedores > 0 ? `${qtdClientesDevedores} fiado` : undefined}
            badgeVariant="warning"
            onPress={() => router.push('/clientes')}
          />
          <HubRow
            icon="servicos"
            title="Serviços"
            subtitle={`${totalServicos.toLocaleString('pt-BR')} cadastrados`}
            onPress={() => router.push('/servicos')}
          />
          <HubRow
            icon="fornecedores"
            title="Fornecedores"
            subtitle={`${totalFornecedores.toLocaleString('pt-BR')} cadastrados`}
            onPress={() => router.push('/fornecedores')}
          />
          <HubRow
            icon="categorias"
            title="Categorias"
            subtitle={`${totalCategorias} cadastradas`}
            onPress={() => router.push('/categorias')}
            isLast
          />
        </View>

        {/* Seção 3: Backup e Planilhas */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Backup & Planilhas
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="backup"
            title="Salvar Backup"
            subtitle="Guardar cópia no Drive ou WhatsApp"
            loading={exportandoLabel === 'backup'}
            onPress={exportarBackupCompleto}
          />
          <HubRow
            icon="restaurar"
            title="Restaurar Backup"
            subtitle="Recuperar dados de um arquivo salvo"
            onPress={() => {
              setMostrarCampoManual(false);
              setModalRestaurarVisivel(true);
            }}
          />
          <HubRow
            icon="venda"
            title="Planilha de Vendas"
            subtitle="Exportar para Excel"
            loading={exportandoLabel === 'vendas'}
            onPress={exportarCsvVendasAction}
          />
          <HubRow
            icon="livro-caixa"
            title="Planilha do Caixa"
            subtitle="Exportar entradas e saídas"
            loading={exportandoLabel === 'caixa'}
            onPress={exportarCsvCaixaAction}
          />
          <HubRow
            icon="estoque"
            title="Planilha de Produtos"
            subtitle="Exportar preços e estoque"
            loading={exportandoLabel === 'estoque'}
            onPress={exportarCsvEstoqueAction}
            isLast
          />
        </View>

        {/* Seção 4: Meu Negócio */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Configurações
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="notificacoes"
            title="Alertas e Lembretes"
            subtitle="Contas, fiado, estoque, O.S. e prazos MEI"
            onPress={() => router.push('/notificacoes')}
          />
          <HubRow
            icon="auditoria"
            title="Privacidade"
            subtitle="Histórico de alterações e ficha"
            onPress={() => router.push('/auditoria-lgpd')}
          />
          <HubRow
            icon="privacidade"
            title="Termos de Uso"
            subtitle="Privacidade e funcionamento offline"
            onPress={() => router.push('/termos-uso')}
          />
          <HubRow
            icon="backup"
            title="Atualizações"
            subtitle={temAtualizacao ? 'Nova versão disponível' : `Versão ${versaoApp} instalada`}
            badgeText={temAtualizacao ? 'Nova' : undefined}
            badgeVariant="primary"
            onPress={() => router.push('/atualizacoes')}
          />
          <HubRow
            icon="financeiro"
            title="Apoiar o Desenvolvedor"
            subtitle="Contribuição voluntária via Pix"
            onPress={() => router.push('/apoiar')}
          />
          <HubRow
            icon="cofre"
            title="Sobre o Aplicativo"
            subtitle={`Versão ${versaoApp}`}
            onPress={() => router.push('/sobre-app')}
            isLast
          />
        </View>

        {/* Seção 5: Zona de Cuidado */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Dados do Celular
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <HubRow
            icon="excluir"
            title="Apagar Todos os Dados"
            subtitle="Limpar o aplicativo e começar do zero"
            destructive
            onPress={limparBaseOperacionalAction}
            isLast={!(__DEV__ && mostrarOpcoesTeste)}
          />
          {__DEV__ && mostrarOpcoesTeste ? (
            <HubRow
              icon="painel"
              title={gerandoCarga ? 'Preenchendo...' : 'Gerar Dados de Teste'}
              subtitle="~27.000 registros fictícios"
              badgeText="Dev"
              badgeVariant="primary"
              onPress={executarCargaMassivaAction}
              isLast
            />
          ) : null}
        </View>

        {__DEV__ ? (
          <ScalePressable
            activeScale={0.98}
            style={styles.devToggleBtn}
            onPress={() => setMostrarOpcoesTeste((v) => !v)}
          >
            <Text style={[styles.devToggleText, { color: colors.textMuted }]}>
              {mostrarOpcoesTeste ? 'Ocultar opções de teste' : 'Opções de desenvolvedor'}
            </Text>
          </ScalePressable>
        ) : null}
      </ScrollView>

      {/* Modal: Recuperar Backup */}
      <AppModal
        visible={modalRestaurarVisivel}
        onClose={() => setModalRestaurarVisivel(false)}
        title="Restaurar Backup"
        subtitle="Escolha o arquivo salvo anteriormente"
      >
        <AppButton
          title={nomeArquivoSelecionado ? 'Trocar Arquivo' : 'Escolher Arquivo'}
          onPress={escolherArquivoBackupDoAparelho}
          variant="outline"
          size="lg"
          style={{ marginBottom: 12 }}
          icon={<AppIcon name="restaurar" size={16} color={colors.primary} accent={colors.accent} />}
        />

        {nomeArquivoSelecionado ? (
          <View
            style={[
              styles.selectedFileBox,
              { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
            ]}
          >
            <AppIcon name="confirmar" size={16} color={colors.success} accent={colors.success} />
            <Text style={[styles.selectedFileText, { color: colors.success }]} numberOfLines={2}>
              {nomeArquivoSelecionado}
            </Text>
          </View>
        ) : null}

        <ScalePressable
          activeScale={0.98}
          style={styles.manualPasteToggle}
          onPress={() => setMostrarCampoManual((v) => !v)}
        >
          <Text style={[styles.manualPasteText, { color: colors.textSecondary }]}>
            {mostrarCampoManual ? 'Ocultar campo de texto' : 'Opções avançadas: colar texto'}
          </Text>
        </ScalePressable>

        {mostrarCampoManual ? (
          <TextInput
            style={[
              styles.jsonInput,
              {
                color: colors.text,
                backgroundColor: colors.backgroundElement,
                borderColor: colors.border,
              },
            ]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="Cole aqui o conteúdo do backup..."
            placeholderTextColor={colors.textMuted}
            value={jsonImportacao}
            onChangeText={setJsonImportacao}
          />
        ) : null}

        <AppButton
          title="Restaurar Dados"
          onPress={confirmarRestauracaoBackup}
          loading={restaurando}
          variant="primary"
          size="lg"
        />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 18,
    marginLeft: 2,
  },
  themeBar: {
    flexDirection: 'row',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  themeSegmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: Radius.md,
    gap: 6,
    paddingHorizontal: 8,
  },
  themeSegmentText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  groupCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  navIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navInfo: {
    flex: 1,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  navDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  rowBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  rowBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 66,
  },
  localTrustCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginTop: 4,
  },
  localTrustText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  modalHelper: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  jsonInput: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 110,
    padding: 12,
    fontSize: 12,
    marginBottom: 16,
  },
  selectedFileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  selectedFileText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  manualPasteToggle: {
    alignSelf: 'center',
    paddingVertical: 8,
    marginBottom: 10,
  },
  manualPasteText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  devToggleBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    marginBottom: 8,
  },
  devToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
