import { and, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  contasPagar,
  contasReceber,
  livroCaixa,
  produtos,
  registrosVendaOs,
} from '@/database/schema';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { RelatorioMeiRepository } from '@/repositories/relatorio-mei.repository';
import {
  AppSettingsService,
  type HorarioLembreteDiario,
  type NotificationPreferences,
  type UpdateCheckSnapshot,
} from '@/services/app-settings.service';
import { compararVersoesSemver, obterVersaoInstalada } from '@/services/update.service';
import { formatCentavosToBRL } from '@/utils/currency';
import { addDays, todayYMD } from '@/utils/date';

export const CANAL_FINANCEIRO = 'financeiro-vencimentos';
export const CANAL_OPERACAO = 'estoque-operacao';
export const CANAL_MEI_SISTEMA = 'mei-sistema';

export const ID_AGENDAMENTO_FINANCEIRO = 'micro-erp-resumo-financeiro-diario';
export const ID_AGENDAMENTO_OPERACAO = 'micro-erp-resumo-operacional-diario';
export const ID_AGENDAMENTO_DAS_18 = 'micro-erp-das-mensal-18';
export const ID_AGENDAMENTO_DAS_20 = 'micro-erp-das-mensal-20';
export const ID_AGENDAMENTO_BACKUP_SEMANAL = 'micro-erp-backup-semanal';

export const ROTAS_NOTIFICACAO_PERMITIDAS = [
  '/contas-pagar',
  '/fiado',
  '/(tabs)/estoque',
  '/ordens-servico',
  '/resumo-mei',
  '/(tabs)/cadastros',
  '/atualizacoes',
  '/notificacoes',
] as const;

export type RotaNotificacaoPermitida = (typeof ROTAS_NOTIFICACAO_PERMITIDAS)[number];

export type CategoriaAlerta =
  | 'CONTAS_PAGAR'
  | 'FIADO'
  | 'ESTOQUE'
  | 'ORDENS_SERVICO'
  | 'MEI'
  | 'BACKUP'
  | 'ATUALIZACAO';

export type NivelAlerta = 'danger' | 'warning' | 'info';

export interface AlertaOperacionalItem {
  id: string;
  categoria: CategoriaAlerta;
  nivel: NivelAlerta;
  titulo: string;
  descricao: string;
  rota: RotaNotificacaoPermitida;
  acaoLabel: string;
}

export interface NotificationsNativeAdapter {
  disponivel: boolean;
  temPermissao: () => Promise<boolean>;
  solicitarPermissao: () => Promise<boolean>;
  configurarCanaisEHandler: () => Promise<void>;
  cancelarPorId: (id: string) => Promise<void>;
  cancelarTodos: () => Promise<void>;
  agendarDiario: (params: {
    id: string;
    canalId: string;
    titulo: string;
    corpo: string;
    rota: RotaNotificacaoPermitida;
    hora: number;
    minuto: number;
  }) => Promise<void>;
  agendarMensal: (params: {
    id: string;
    canalId: string;
    titulo: string;
    corpo: string;
    rota: RotaNotificacaoPermitida;
    dia: number;
    hora: number;
    minuto: number;
  }) => Promise<void>;
  agendarSemanal: (params: {
    id: string;
    canalId: string;
    titulo: string;
    corpo: string;
    rota: RotaNotificacaoPermitida;
    diaSemana: number;
    hora: number;
    minuto: number;
  }) => Promise<void>;
  dispararImediata: (params: {
    id?: string;
    canalId: string;
    titulo: string;
    corpo: string;
    rota: RotaNotificacaoPermitida;
    segundosAtraso?: number;
  }) => Promise<void>;
}

let cachedNotificationsPkg: typeof import('expo-notifications') | null | undefined;
let handlerConfigurado = false;

function obterExpoNotificationsPkg(): typeof import('expo-notifications') | null {
  if (cachedNotificationsPkg !== undefined) {
    return cachedNotificationsPkg;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: (name: string) => unknown;
    };
    if (
      typeof expoCore?.requireOptionalNativeModule === 'function' &&
      !expoCore.requireOptionalNativeModule('ExpoNotificationScheduler')
    ) {
      cachedNotificationsPkg = null;
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedNotificationsPkg = require('expo-notifications') as typeof import('expo-notifications');
    return cachedNotificationsPkg;
  } catch {
    cachedNotificationsPkg = null;
    return null;
  }
}

function obterPlataformaOS(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require('react-native') as { Platform?: { OS?: string } };
    return rn?.Platform?.OS ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function criarAdapterNativoPadrao(): NotificationsNativeAdapter {
  const pkg = obterExpoNotificationsPkg();
  if (!pkg) {
    return {
      disponivel: false,
      temPermissao: async () => false,
      solicitarPermissao: async () => false,
      configurarCanaisEHandler: async () => {},
      cancelarPorId: async () => {},
      cancelarTodos: async () => {},
      agendarDiario: async () => {},
      agendarMensal: async () => {},
      agendarSemanal: async () => {},
      dispararImediata: async () => {},
    };
  }

  return {
    disponivel: true,
    async temPermissao() {
      try {
        const status = await pkg.getPermissionsAsync();
        return Boolean(status.granted);
      } catch {
        return false;
      }
    },
    async solicitarPermissao() {
      try {
        const atual = await pkg.getPermissionsAsync();
        if (atual.granted) return true;
        const pedido = await pkg.requestPermissionsAsync();
        return Boolean(pedido.granted);
      } catch {
        return false;
      }
    },
    async configurarCanaisEHandler() {
      if (!handlerConfigurado) {
        pkg.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
          }),
        });
        handlerConfigurado = true;
      }

      if (obterPlataformaOS() === 'android') {
        await Promise.all([
          pkg.setNotificationChannelAsync(CANAL_FINANCEIRO, {
            name: 'Contas a Pagar e Cobranças de Fiado',
            importance: pkg.AndroidImportance.HIGH,
            vibrationPattern: [0, 220, 140, 220],
            lightColor: '#0F6B73',
          }),
          pkg.setNotificationChannelAsync(CANAL_OPERACAO, {
            name: 'Estoque Baixo e Ordens de Serviço',
            importance: pkg.AndroidImportance.DEFAULT,
            lightColor: '#EA580C',
          }),
          pkg.setNotificationChannelAsync(CANAL_MEI_SISTEMA, {
            name: 'Lembretes do MEI, Backup e Atualizações',
            importance: pkg.AndroidImportance.DEFAULT,
            lightColor: '#0F6B73',
          }),
        ]);
      }
    },
    async cancelarPorId(id: string) {
      try {
        await pkg.cancelScheduledNotificationAsync(id);
      } catch {
        // ignora caso não exista agendamento prévio com esse ID
      }
    },
    async cancelarTodos() {
      try {
        await pkg.cancelAllScheduledNotificationsAsync();
      } catch {
        // fallback seguro
      }
    },
    async agendarDiario({ id, canalId, titulo, corpo, rota, hora, minuto }) {
      await pkg.cancelScheduledNotificationAsync(id).catch(() => {});
      await pkg.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: titulo,
          body: corpo,
          sound: 'default',
          color: '#0F6B73',
          data: { rota },
        },
        trigger: {
          type: pkg.SchedulableTriggerInputTypes.DAILY,
          hour: hora,
          minute: minuto,
          channelId: canalId,
        },
      });
    },
    async agendarMensal({ id, canalId, titulo, corpo, rota, dia, hora, minuto }) {
      await pkg.cancelScheduledNotificationAsync(id).catch(() => {});
      await pkg.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: titulo,
          body: corpo,
          sound: 'default',
          color: '#0F6B73',
          data: { rota },
        },
        trigger: {
          type: pkg.SchedulableTriggerInputTypes.MONTHLY,
          day: dia,
          hour: hora,
          minute: minuto,
          channelId: canalId,
        },
      });
    },
    async agendarSemanal({ id, canalId, titulo, corpo, rota, diaSemana, hora, minuto }) {
      await pkg.cancelScheduledNotificationAsync(id).catch(() => {});
      await pkg.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: titulo,
          body: corpo,
          sound: 'default',
          color: '#0F6B73',
          data: { rota },
        },
        trigger: {
          type: pkg.SchedulableTriggerInputTypes.WEEKLY,
          weekday: diaSemana,
          hour: hora,
          minute: minuto,
          channelId: canalId,
        },
      });
    },
    async dispararImediata({ id, canalId, titulo, corpo, rota, segundosAtraso = 1 }) {
      await pkg.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: titulo,
          body: corpo,
          sound: 'default',
          color: '#0F6B73',
          data: { rota },
        },
        trigger:
          segundosAtraso > 0
            ? {
                type: pkg.SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: Math.max(1, Math.round(segundosAtraso)),
                repeats: false,
                channelId: canalId,
              }
            : obterPlataformaOS() === 'android'
            ? { channelId: canalId }
            : null,
      });
    },
  };
}

export function parseHorarioLembrete(horario: HorarioLembreteDiario): {
  hora: number;
  minuto: number;
} {
  const [hStr, mStr] = horario.split(':');
  const hora = Number.parseInt(hStr ?? '8', 10);
  const minuto = Number.parseInt(mStr ?? '30', 10);
  return {
    hora: Number.isFinite(hora) && hora >= 0 && hora <= 23 ? hora : 8,
    minuto: Number.isFinite(minuto) && minuto >= 0 && minuto <= 59 ? minuto : 30,
  };
}

export function extrairRotaSeguraNotificacao(
  dataPayload: unknown,
): RotaNotificacaoPermitida | null {
  if (!dataPayload || typeof dataPayload !== 'object') return null;
  const candidata = (dataPayload as { rota?: unknown }).rota;
  if (typeof candidata !== 'string') return null;
  return (ROTAS_NOTIFICACAO_PERMITIDAS as readonly string[]).includes(candidata)
    ? (candidata as RotaNotificacaoPermitida)
    : null;
}

export const NotificationService = {
  moduloNativoDisponivel(): boolean {
    return Boolean(obterExpoNotificationsPkg());
  },

  async inicializarCanaisEHandler(adapter = criarAdapterNativoPadrao()): Promise<void> {
    if (!adapter.disponivel) return;
    await adapter.configurarCanaisEHandler();
  },

  /**
   * Consulta rapidamente o banco local para montar a lista de alertas ativos do dia
   * (usada tanto na Central de Alertas in-app quanto no agendamento inteligente no celular).
   */
  async coletarAlertasOperacionais(
    db: Database,
    opcoes?: { hoje?: string; versaoInstalada?: string },
  ): Promise<AlertaOperacionalItem[]> {
    const hoje = opcoes?.hoje ?? todayYMD();
    const amanha = addDays(hoje, 1);
    const limiteOsParada = addDays(hoje, -3);
    const anoAtual = Number.parseInt(hoje.slice(0, 4), 10) || new Date().getFullYear();
    const diaDoMes = Number.parseInt(hoje.slice(8, 10), 10) || new Date().getDate();
    const versaoLocal = (opcoes?.versaoInstalada ?? obterVersaoInstalada()).replace(/^v/i, '');

    const contaPagarRepo = new ContaPagarRepository(db);
    const contaReceberRepo = new ContaReceberRepository(db);
    const produtoRepo = new ProdutoRepository(db);
    const meiRepo = new RelatorioMeiRepository(db);

    const [
      resumoCp,
      cpVencendoHojeRows,
      cpVencendoAmanhaRows,
      resumoCr,
      crVencidoRows,
      contagemEstoque,
      osParadasRows,
      resumoMei,
      movimentoCountRows,
      prefsNotif,
      runtimeNotif,
      prefsUpdate,
    ] = await Promise.all([
      contaPagarRepo.obterResumoAberto(hoje),
      db
        .select({
          total: sql<number>`coalesce(sum(${contasPagar.valorCentavos}), 0)`,
          qtd: sql<number>`count(${contasPagar.id})`,
        })
        .from(contasPagar)
        .where(
          and(
            isNull(contasPagar.deletedAt),
            eq(contasPagar.status, 'ABERTO'),
            lte(contasPagar.dataVencimento, hoje),
          ),
        ),
      db
        .select({
          total: sql<number>`coalesce(sum(${contasPagar.valorCentavos}), 0)`,
          qtd: sql<number>`count(${contasPagar.id})`,
        })
        .from(contasPagar)
        .where(
          and(
            isNull(contasPagar.deletedAt),
            eq(contasPagar.status, 'ABERTO'),
            eq(contasPagar.dataVencimento, amanha),
          ),
        ),
      contaReceberRepo.obterResumoAberto(hoje),
      db
        .select({
          saldo: sql<number>`coalesce(sum(${contasReceber.valorOriginalCentavos} - ${contasReceber.valorPagoCentavos}), 0)`,
          clientes: sql<number>`count(distinct ${contasReceber.clienteId})`,
        })
        .from(contasReceber)
        .where(
          and(
            isNull(contasReceber.deletedAt),
            inArray(contasReceber.status, ['ABERTO', 'PARCIAL']),
            lte(contasReceber.dataVencimento, hoje),
          ),
        ),
      produtoRepo.obterContagemEstoque(),
      db
        .select({
          qtd: sql<number>`count(${registrosVendaOs.id})`,
        })
        .from(registrosVendaOs)
        .where(
          and(
            isNull(registrosVendaOs.deletedAt),
            inArray(registrosVendaOs.status, ['ORCAMENTO', 'EM_ANDAMENTO']),
            sql`substr(${registrosVendaOs.dataRegistro}, 1, 10) <= ${limiteOsParada}`,
          ),
        ),
      meiRepo.obterResumoAnualDasn(anoAtual),
      db
        .select({
          qtd: sql<number>`count(${livroCaixa.id})`,
        })
        .from(livroCaixa)
        .where(isNull(livroCaixa.deletedAt)),
      AppSettingsService.getNotificationPreferences(),
      AppSettingsService.getNotificationRuntimeState(),
      AppSettingsService.getUpdatePreferences(),
    ]);

    const alertas: AlertaOperacionalItem[] = [];

    // 1. Contas a Pagar (vencidas/hoje ou amanhã)
    if (prefsNotif.contasPagar) {
      const qtdHojeOuAtrasadas = Number(cpVencendoHojeRows[0]?.qtd ?? resumoCp.qtdVencendoAteHoje);
      const valorHojeOuAtrasadas = Number(cpVencendoHojeRows[0]?.total ?? 0);
      const qtdAmanha = Number(cpVencendoAmanhaRows[0]?.qtd ?? 0);
      const valorAmanha = Number(cpVencendoAmanhaRows[0]?.total ?? 0);

      if (qtdHojeOuAtrasadas > 0) {
        alertas.push({
          id: 'contas-pagar-hoje',
          categoria: 'CONTAS_PAGAR',
          nivel: 'danger',
          titulo:
            qtdHojeOuAtrasadas === 1
              ? '1 conta vence hoje ou está atrasada'
              : `${qtdHojeOuAtrasadas} contas vencem hoje ou estão atrasadas`,
          descricao: `Total pendente de ${formatCentavosToBRL(valorHojeOuAtrasadas)}. Confira para evitar multa e juros.`,
          rota: '/contas-pagar',
          acaoLabel: 'Ver Contas',
        });
      } else if (qtdAmanha > 0) {
        alertas.push({
          id: 'contas-pagar-amanha',
          categoria: 'CONTAS_PAGAR',
          nivel: 'warning',
          titulo:
            qtdAmanha === 1
              ? '1 conta vence amanhã'
              : `${qtdAmanha} contas vencem amanhã`,
          descricao: `Valor previsto de ${formatCentavosToBRL(valorAmanha)}.`,
          rota: '/contas-pagar',
          acaoLabel: 'Programar',
        });
      }
    }

    // 2. Caderneta de Fiado Vencendo Hoje ou Atrasada
    if (prefsNotif.fiadoAtrasado && resumoCr.qtdVencendoAteHoje > 0) {
      const saldoVencido = Number(crVencidoRows[0]?.saldo ?? resumoCr.totalAbertoCentavos);
      const qtdCli = Math.max(1, Number(crVencidoRows[0]?.clientes ?? 1));
      alertas.push({
        id: 'fiado-vencido',
        categoria: 'FIADO',
        nivel: 'warning',
        titulo:
          resumoCr.qtdVencendoAteHoje === 1
            ? '1 parcela de fiado para cobrar'
            : `${resumoCr.qtdVencendoAteHoje} parcelas de fiado vencidas ou para hoje`,
        descricao: `${qtdCli} ${qtdCli === 1 ? 'cliente soma' : 'clientes somam'} ${formatCentavosToBRL(saldoVencido)} pendentes. Envie lembrete pelo WhatsApp.`,
        rota: '/fiado',
        acaoLabel: 'Cobrar Fiado',
      });
    }

    // 3. Estoque Crítico ou Zerado
    const totalEstoqueBaixo = contagemEstoque.qtdCriticos + contagemEstoque.qtdZerados;
    if (prefsNotif.estoqueCritico && totalEstoqueBaixo > 0) {
      const detalheZerados =
        contagemEstoque.qtdZerados > 0
          ? ` (${contagemEstoque.qtdZerados} ${contagemEstoque.qtdZerados === 1 ? 'zerado' : 'zerados'})`
          : '';
      alertas.push({
        id: 'estoque-critico',
        categoria: 'ESTOQUE',
        nivel: contagemEstoque.qtdZerados > 0 ? 'danger' : 'warning',
        titulo:
          totalEstoqueBaixo === 1
            ? `1 produto com estoque acabando${detalheZerados}`
            : `${totalEstoqueBaixo} produtos com estoque acabando${detalheZerados}`,
        descricao: 'Confira os itens abaixo do estoque mínimo para repor a tempo.',
        rota: '/(tabs)/estoque',
        acaoLabel: 'Ver Estoque',
      });
    }

    // 4. Ordens de Serviço Paradas há 3+ dias
    const qtdOsParadas = Number(osParadasRows[0]?.qtd ?? 0);
    if (prefsNotif.ordensServicoParadas && qtdOsParadas > 0) {
      alertas.push({
        id: 'os-paradas',
        categoria: 'ORDENS_SERVICO',
        nivel: 'info',
        titulo:
          qtdOsParadas === 1
            ? '1 ordem de serviço aberta há mais de 3 dias'
            : `${qtdOsParadas} ordens de serviço abertas há mais de 3 dias`,
        descricao: 'Revise orçamentos pendentes ou serviços em andamento com clientes.',
        rota: '/ordens-servico',
        acaoLabel: 'Abrir O.S.',
      });
    }

    // 5. Obrigações do MEI (Teto Anual 80%/100% + Lembrete DAS nos dias 18 a 20)
    if (prefsNotif.obrigacoesMei) {
      if (resumoMei.ultrapassouLimite) {
        alertas.push({
          id: 'mei-limite-ultrapassado',
          categoria: 'MEI',
          nivel: 'danger',
          titulo: 'Faturamento anual acima do limite do MEI',
          descricao: `Total de ${formatCentavosToBRL(resumoMei.receitaBrutaTotalCentavos)} no ano. Converse com um contador sobre o reenquadramento.`,
          rota: '/resumo-mei',
          acaoLabel: 'Ver Resumo MEI',
        });
      } else if (resumoMei.alertaProximoLimite) {
        alertas.push({
          id: 'mei-limite-proximo',
          categoria: 'MEI',
          nivel: 'warning',
          titulo: `Faturamento em ${resumoMei.percentualLimiteUsado.toFixed(0)}% do limite anual do MEI`,
          descricao: `Restam ${formatCentavosToBRL(resumoMei.restanteLimiteCentavos)} dentro do teto proporcional de ${anoAtual}.`,
          rota: '/resumo-mei',
          acaoLabel: 'Acompanhar',
        });
      }

      if (diaDoMes >= 18 && diaDoMes <= 20) {
        alertas.push({
          id: 'mei-das-mensal',
          categoria: 'MEI',
          nivel: 'info',
          titulo: 'Lembrete mensal: guia DAS do MEI vence dia 20',
          descricao: 'Confira se o boleto mensal do MEI já foi pago e anotado nas suas contas.',
          rota: '/contas-pagar',
          acaoLabel: 'Conferir Contas',
        });
      }
    }

    // 6. Cópia de Segurança Semanal (apenas se já existirem lançamentos e > 7 dias sem backup)
    const qtdLancamentos = Number(movimentoCountRows[0]?.qtd ?? 0);
    if (prefsNotif.backupSemanal && qtdLancamentos > 0) {
      let precisaBackup = false;
      if (!runtimeNotif.ultimoBackupEm) {
        precisaBackup = qtdLancamentos >= 5;
      } else {
        const msDesdeBackup = Date.now() - new Date(runtimeNotif.ultimoBackupEm).getTime();
        precisaBackup = Number.isFinite(msDesdeBackup) && msDesdeBackup >= 7 * 24 * 60 * 60 * 1000;
      }

      if (precisaBackup) {
        alertas.push({
          id: 'backup-semanal',
          categoria: 'BACKUP',
          nivel: 'info',
          titulo: 'Hora de guardar uma Cópia de Segurança',
          descricao: 'Como tudo fica só neste celular, salve um backup no seu Drive ou WhatsApp.',
          rota: '/(tabs)/cadastros',
          acaoLabel: 'Salvar Backup',
        });
      }
    }

    // 7. Nova Versão do Aplicativo
    const ultimoUpdate = prefsUpdate.ultimoResultado;
    if (
      prefsNotif.atualizacoesApp &&
      ultimoUpdate?.atualizacaoDisponivel &&
      compararVersoesSemver(ultimoUpdate.versaoMaisRecente, versaoLocal) > 0
    ) {
      alertas.push({
        id: 'atualizacao-disponivel',
        categoria: 'ATUALIZACAO',
        nivel: 'info',
        titulo: `Nova versão ${ultimoUpdate.versaoMaisRecente} disponível`,
        descricao: 'Veja o que mudou e baixe a versão oficial mais recente quando quiser.',
        rota: '/atualizacoes',
        acaoLabel: 'Ver Novidades',
      });
    }

    return alertas;
  },

  /**
   * Ativa ou desativa os lembretes nativos do celular, solicitando permissão apenas quando ativado.
   */
  async alternarLembretesCelular(
    ativar: boolean,
    db: Database,
    adapter = criarAdapterNativoPadrao(),
  ): Promise<{ ok: boolean; motivo?: 'MODULO_INDISPONIVEL' | 'PERMISSAO_NEGADA' }> {
    const prefsAtuais = await AppSettingsService.getNotificationPreferences();

    if (!ativar) {
      const novasPrefs: NotificationPreferences = {
        ...prefsAtuais,
        lembretesCelularAtivos: false,
      };
      await AppSettingsService.setNotificationPreferences(novasPrefs);
      if (adapter.disponivel) {
        await adapter.cancelarTodos();
      }
      return { ok: true };
    }

    if (!adapter.disponivel) {
      return { ok: false, motivo: 'MODULO_INDISPONIVEL' };
    }

    await adapter.configurarCanaisEHandler();
    const permitido = await adapter.solicitarPermissao();
    if (!permitido) {
      return { ok: false, motivo: 'PERMISSAO_NEGADA' };
    }

    const novasPrefs: NotificationPreferences = {
      ...prefsAtuais,
      lembretesCelularAtivos: true,
    };
    await AppSettingsService.setNotificationPreferences(novasPrefs);
    await this.sincronizarAgendamentosLocais(db, adapter);
    return { ok: true };
  },

  /**
   * Reconcilia os lembretes agendados no sistema operacional sem gerar duplicatas ou spam.
   */
  async sincronizarAgendamentosLocais(
    db: Database,
    adapter = criarAdapterNativoPadrao(),
    opcoes?: { hoje?: string },
  ): Promise<{ agendados: string[] }> {
    if (!adapter.disponivel) return { agendados: [] };

    const prefs = await AppSettingsService.getNotificationPreferences();
    if (!prefs.lembretesCelularAtivos) {
      await adapter.cancelarTodos();
      return { agendados: [] };
    }

    const permitido = await adapter.temPermissao();
    if (!permitido) {
      return { agendados: [] };
    }

    await adapter.configurarCanaisEHandler();

    const alertas = await this.coletarAlertasOperacionais(db, opcoes);
    const { hora, minuto } = parseHorarioLembrete(prefs.horarioDiario);
    const agendados: string[] = [];

    // 1. Resumo diário financeiro (Contas a pagar + Fiado)
    const financeiros = alertas.filter(
      (a) => a.categoria === 'CONTAS_PAGAR' || a.categoria === 'FIADO',
    );
    if (financeiros.length > 0) {
      const principal = financeiros[0];
      const corpo =
        financeiros.length === 1
          ? principal.descricao
          : financeiros.map((f) => `• ${f.titulo}`).join('\n');
      const rotaAlvo: RotaNotificacaoPermitida =
        financeiros.length === 1 ? principal.rota : '/notificacoes';

      await adapter.agendarDiario({
        id: ID_AGENDAMENTO_FINANCEIRO,
        canalId: CANAL_FINANCEIRO,
        titulo:
          financeiros.length === 1
            ? principal.titulo
            : `Lembretes financeiros de hoje (${financeiros.length})`,
        corpo,
        rota: rotaAlvo,
        hora,
        minuto,
      });
      agendados.push(ID_AGENDAMENTO_FINANCEIRO);
    } else {
      await adapter.cancelarPorId(ID_AGENDAMENTO_FINANCEIRO);
    }

    // 2. Resumo diário operacional (Estoque + O.S. paradas) — 5 minutos após o financeiro
    const operacionais = alertas.filter(
      (a) => a.categoria === 'ESTOQUE' || a.categoria === 'ORDENS_SERVICO',
    );
    if (operacionais.length > 0) {
      const principal = operacionais[0];
      const totalMin = hora * 60 + minuto + 5;
      const horaOp = Math.floor(totalMin / 60) % 24;
      const minOp = totalMin % 60;

      await adapter.agendarDiario({
        id: ID_AGENDAMENTO_OPERACAO,
        canalId: CANAL_OPERACAO,
        titulo:
          operacionais.length === 1
            ? principal.titulo
            : 'Atenção no estoque e ordens de serviço',
        corpo:
          operacionais.length === 1
            ? principal.descricao
            : operacionais.map((o) => `• ${o.titulo}`).join('\n'),
        rota: operacionais.length === 1 ? principal.rota : '/notificacoes',
        hora: horaOp,
        minuto: minOp,
      });
      agendados.push(ID_AGENDAMENTO_OPERACAO);
    } else {
      await adapter.cancelarPorId(ID_AGENDAMENTO_OPERACAO);
    }

    // 3. Lembrete mensal fixo do guia DAS do MEI (dias 18 e 20 às 09:00)
    if (prefs.obrigacoesMei) {
      await adapter.agendarMensal({
        id: ID_AGENDAMENTO_DAS_18,
        canalId: CANAL_MEI_SISTEMA,
        titulo: 'Guia DAS do MEI vence dia 20',
        corpo: 'Faltam 2 dias para o vencimento mensal do DAS. Confira suas contas a pagar.',
        rota: '/contas-pagar',
        dia: 18,
        hora: 9,
        minuto: 0,
      });
      await adapter.agendarMensal({
        id: ID_AGENDAMENTO_DAS_20,
        canalId: CANAL_MEI_SISTEMA,
        titulo: 'Hoje é dia 20: vencimento do DAS do MEI',
        corpo: 'Verifique se o boleto mensal do MEI já foi pago.',
        rota: '/contas-pagar',
        dia: 20,
        hora: 9,
        minuto: 0,
      });
      agendados.push(ID_AGENDAMENTO_DAS_18, ID_AGENDAMENTO_DAS_20);
    } else {
      await adapter.cancelarPorId(ID_AGENDAMENTO_DAS_18);
      await adapter.cancelarPorId(ID_AGENDAMENTO_DAS_20);
    }

    // 4. Lembrete semanal de Cópia de Segurança (Sexta-feira, diaSemana=6, às 17:30)
    if (prefs.backupSemanal) {
      await adapter.agendarSemanal({
        id: ID_AGENDAMENTO_BACKUP_SEMANAL,
        canalId: CANAL_MEI_SISTEMA,
        titulo: 'Cópia de Segurança da Semana',
        corpo: 'Guarde um backup rápido das suas vendas e caixa no Drive ou WhatsApp.',
        rota: '/(tabs)/cadastros',
        diaSemana: 6,
        hora: 17,
        minuto: 30,
      });
      agendados.push(ID_AGENDAMENTO_BACKUP_SEMANAL);
    } else {
      await adapter.cancelarPorId(ID_AGENDAMENTO_BACKUP_SEMANAL);
    }

    return { agendados };
  },

  /**
   * Chamado após concluir uma Venda no PDV ou Ordem de Serviço:
   * - Dispara alerta imediato (máx. 1x por produto por dia) caso algum item vendido atinja o estoque mínimo/zero;
   * - Dispara alerta preventivo (1x por faixa no ano) caso o faturamento anual atinja 80% ou 100% do teto MEI;
   * - Atualiza os agendamentos locais.
   */
  async avaliarEventosPosOperacao(
    db: Database,
    produtoIdsEnvolvidos: number[] = [],
    adapter = criarAdapterNativoPadrao(),
  ): Promise<void> {
    const prefs = await AppSettingsService.getNotificationPreferences();
    if (!prefs.lembretesCelularAtivos || !adapter.disponivel) return;

    const permitido = await adapter.temPermissao();
    if (!permitido) return;

    await adapter.configurarCanaisEHandler();

    const hoje = todayYMD();
    const runtime = await AppSettingsService.getNotificationRuntimeState();
    let runtimeAlterado = false;

    const idsJaAlertadosHoje =
      runtime.estoqueAlertadoHojeData === hoje ? [...runtime.estoqueAlertadoHojeIds] : [];
    if (runtime.estoqueAlertadoHojeData !== hoje) {
      runtime.estoqueAlertadoHojeData = hoje;
      runtime.estoqueAlertadoHojeIds = [];
      runtimeAlterado = true;
    }

    // 1. Verifica estoque crítico dos itens recém-movimentados
    const idsUnicos = Array.from(
      new Set(produtoIdsEnvolvidos.filter((id) => Number.isInteger(id) && id > 0)),
    );

    if (prefs.estoqueCritico && idsUnicos.length > 0) {
      const itens = await db
        .select()
        .from(produtos)
        .where(and(inArray(produtos.id, idsUnicos), isNull(produtos.deletedAt)));

      const novosCriticos = itens.filter(
        (p) =>
          p.controlarEstoque &&
          p.estoqueAtual <= p.estoqueMinimo &&
          !idsJaAlertadosHoje.includes(p.id),
      );

      if (novosCriticos.length > 0) {
        for (const p of novosCriticos) {
          idsJaAlertadosHoje.push(p.id);
        }
        runtime.estoqueAlertadoHojeData = hoje;
        runtime.estoqueAlertadoHojeIds = idsJaAlertadosHoje;
        runtimeAlterado = true;

        if (novosCriticos.length === 1) {
          const item = novosCriticos[0];
          const zerou = item.estoqueAtual <= 0;
          await adapter.dispararImediata({
            canalId: CANAL_OPERACAO,
            titulo: zerou
              ? `Estoque zerado: ${item.nome}`
              : `Estoque acabando: ${item.nome}`,
            corpo: zerou
              ? 'O saldo deste item chegou a zero após o último registro.'
              : `Restam ${item.estoqueAtual} ${item.unidadeMedida} (mínimo definido: ${item.estoqueMinimo}).`,
            rota: '/(tabs)/estoque',
            segundosAtraso: 2,
          });
        } else {
          await adapter.dispararImediata({
            canalId: CANAL_OPERACAO,
            titulo: `${novosCriticos.length} produtos entraram em estoque baixo`,
            corpo: novosCriticos
              .slice(0, 3)
              .map((p) => p.nome)
              .join(', '),
            rota: '/(tabs)/estoque',
            segundosAtraso: 2,
          });
        }
      }
    }

    // 2. Verifica faixa de limite anual do MEI (80% ou 100%)
    if (prefs.obrigacoesMei) {
      const anoAtual = Number.parseInt(hoje.slice(0, 4), 10) || new Date().getFullYear();
      const meiRepo = new RelatorioMeiRepository(db);
      const resumo = await meiRepo.obterResumoAnualDasn(anoAtual);

      const chaveNivel = resumo.ultrapassouLimite
        ? `${anoAtual}-100`
        : resumo.alertaProximoLimite
        ? `${anoAtual}-80`
        : null;

      if (chaveNivel && runtime.alertaTetoMeiNivelAno !== chaveNivel) {
        runtime.alertaTetoMeiNivelAno = chaveNivel;
        runtimeAlterado = true;

        await adapter.dispararImediata({
          canalId: CANAL_MEI_SISTEMA,
          titulo: resumo.ultrapassouLimite
            ? 'Atenção: limite anual do MEI ultrapassado'
            : `Atenção: ${resumo.percentualLimiteUsado.toFixed(0)}% do limite anual do MEI atingido`,
          corpo: resumo.ultrapassouLimite
            ? 'Seu faturamento registrado passou do teto anual. Consulte um contador.'
            : `Restam ${formatCentavosToBRL(resumo.restanteLimiteCentavos)} dentro do limite de ${anoAtual}.`,
          rota: '/resumo-mei',
          segundosAtraso: 3,
        });
      }
    }

    if (runtimeAlterado) {
      await AppSettingsService.setNotificationRuntimeState(runtime);
    }

    await this.sincronizarAgendamentosLocais(db, adapter);
  },

  /**
   * Dispara no máximo uma única notificação por nova versão detectada.
   */
  async notificarNovaVersaoSeNecessario(
    resultadoUpdate: UpdateCheckSnapshot | null,
    adapter = criarAdapterNativoPadrao(),
  ): Promise<boolean> {
    if (!resultadoUpdate || !resultadoUpdate.atualizacaoDisponivel) return false;
    if (!adapter.disponivel) return false;

    const prefs = await AppSettingsService.getNotificationPreferences();
    if (!prefs.lembretesCelularAtivos || !prefs.atualizacoesApp) return false;

    const versaoLocal = obterVersaoInstalada().replace(/^v/i, '');
    if (compararVersoesSemver(resultadoUpdate.versaoMaisRecente, versaoLocal) <= 0) {
      return false;
    }

    const runtime = await AppSettingsService.getNotificationRuntimeState();
    if (runtime.ultimaVersaoNotificada === resultadoUpdate.versaoMaisRecente) {
      return false;
    }

    const permitido = await adapter.temPermissao();
    if (!permitido) return false;

    await adapter.configurarCanaisEHandler();
    await adapter.dispararImediata({
      canalId: CANAL_MEI_SISTEMA,
      titulo: `Nova versão ${resultadoUpdate.versaoMaisRecente} do Micro ERP`,
      corpo: 'Toque para conferir o que mudou e atualizar quando quiser.',
      rota: '/atualizacoes',
      segundosAtraso: 2,
    });

    await AppSettingsService.setNotificationRuntimeState({
      ...runtime,
      ultimaVersaoNotificada: resultadoUpdate.versaoMaisRecente,
    });

    return true;
  },

  async enviarNotificacaoTeste(adapter = criarAdapterNativoPadrao()): Promise<boolean> {
    if (!adapter.disponivel) return false;
    await adapter.configurarCanaisEHandler();
    const permitido = await adapter.solicitarPermissao();
    if (!permitido) return false;

    await adapter.dispararImediata({
      canalId: CANAL_FINANCEIRO,
      titulo: 'Lembretes ativos no seu celular!',
      corpo: 'Tudo certo: o Micro ERP vai avisar sobre contas, fiado, estoque e prazos do MEI.',
      rota: '/notificacoes',
      segundosAtraso: 1,
    });
    return true;
  },

  /**
   * Registra ouvinte para abrir a tela certa quando o usuário toca em uma notificação.
   */
  observarToquesEmNotificacao(
    onNavegar: (rota: RotaNotificacaoPermitida) => void,
  ): () => void {
    const pkg = obterExpoNotificationsPkg();
    if (!pkg) return () => {};

    let ultimaNotificacaoProcessadaId: string | null = null;

    const processarResposta = (
      resp: import('expo-notifications').NotificationResponse | null | undefined,
    ) => {
      if (!resp) return;
      const reqId = resp.notification?.request?.identifier ?? null;
      if (reqId && reqId === ultimaNotificacaoProcessadaId) return;
      const rota = extrairRotaSeguraNotificacao(resp.notification?.request?.content?.data);
      if (rota) {
        ultimaNotificacaoProcessadaId = reqId;
        onNavegar(rota);
      }
    };

    if (typeof pkg.getLastNotificationResponse === 'function') {
      try {
        processarResposta(pkg.getLastNotificationResponse());
      } catch {
        // fallback seguro
      }
    }

    const sub = pkg.addNotificationResponseReceivedListener((response) => {
      processarResposta(response);
    });

    return () => {
      sub.remove();
    };
  },
};
