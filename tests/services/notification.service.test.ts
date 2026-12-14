import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import {
  clientes,
  contasPagar,
  contasReceber,
  livroCaixa,
  meiosPagamento,
  produtos,
  registrosItens,
  registrosVendaOs,
} from '@/database/schema';
import { eq } from 'drizzle-orm';

const secureStoreMemory = new Map<string, string>();

mock.module('expo-constants', () => ({
  default: {
    expoConfig: {
      version: '1.1.2',
    },
  },
}));

mock.module('expo-secure-store', () => ({
  getItemAsync: async (key: string) => secureStoreMemory.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    secureStoreMemory.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    secureStoreMemory.delete(key);
  },
}));

const { AppSettingsService, DEFAULT_NOTIFICATION_PREFS } = await import(
  '@/services/app-settings.service'
);
const {
  NotificationService,
  extrairRotaSeguraNotificacao,
  parseHorarioLembrete,
  ID_AGENDAMENTO_FINANCEIRO,
  ID_AGENDAMENTO_OPERACAO,
  ID_AGENDAMENTO_DAS_18,
  ID_AGENDAMENTO_DAS_20,
  ID_AGENDAMENTO_BACKUP_SEMANAL,
} = await import('@/services/notification.service');

import type { NotificationsNativeAdapter } from '@/services/notification.service';

function criarMockAdapter() {
  const diarios: { id: string; titulo: string; corpo: string; rota: string; hora: number; minuto: number }[] = [];
  const mensais: { id: string; dia: number }[] = [];
  const semanais: { id: string; diaSemana: number }[] = [];
  const imediatas: { titulo: string; corpo: string; rota: string }[] = [];
  const cancelados: string[] = [];

  const adapter: NotificationsNativeAdapter = {
    disponivel: true,
    temPermissao: async () => true,
    solicitarPermissao: async () => true,
    configurarCanaisEHandler: async () => {},
    cancelarPorId: async (id) => {
      cancelados.push(id);
    },
    cancelarTodos: async () => {
      diarios.length = 0;
      mensais.length = 0;
      semanais.length = 0;
    },
    agendarDiario: async (p) => {
      diarios.push(p);
    },
    agendarMensal: async (p) => {
      mensais.push({ id: p.id, dia: p.dia });
    },
    agendarSemanal: async (p) => {
      semanais.push({ id: p.id, diaSemana: p.diaSemana });
    },
    dispararImediata: async (p) => {
      imediatas.push({ titulo: p.titulo, corpo: p.corpo, rota: p.rota });
    },
  };

  return { adapter, diarios, mensais, semanais, imediatas, cancelados };
}

describe('Service: NotificationService (Alertas e Lembretes 100% Locais)', () => {
  beforeEach(() => {
    secureStoreMemory.clear();
  });

  it('deve validar rotas permitidas e horarios de lembrete com seguranca', () => {
    expect(parseHorarioLembrete('08:30')).toEqual({ hora: 8, minuto: 30 });
    expect(parseHorarioLembrete('18:00')).toEqual({ hora: 18, minuto: 0 });

    expect(extrairRotaSeguraNotificacao({ rota: '/contas-pagar' })).toBe('/contas-pagar');
    expect(extrairRotaSeguraNotificacao({ rota: '/fiado' })).toBe('/fiado');
    expect(extrairRotaSeguraNotificacao({ rota: 'https://evil.com' })).toBeNull();
    expect(extrairRotaSeguraNotificacao(null)).toBeNull();
  });

  it('deve detectar contas vencendo, fiado atrasado, estoque critico, O.S. parada, DAS dia 20 e backup pendente', async () => {
    const { db, sqlite } = createTestDatabase();
    try {
      const hoje = '2026-12-20';

      // Cliente + Fiado vencido
      const [cli] = await db
        .insert(clientes)
        .values({ nome: 'João da Oficina', telefone: '11999998888' })
        .returning();

      await db.insert(contasReceber).values({
        clienteId: cli.id,
        descricao: 'Parcela 1/1',
        valorOriginalCentavos: 15000,
        valorPagoCentavos: 0,
        status: 'ABERTO',
        dataVencimento: '2026-12-19',
      });

      // Conta a pagar vencendo hoje
      await db.insert(contasPagar).values({
        descricao: 'Conta de Energia',
        valorCentavos: 22000,
        status: 'ABERTO',
        dataVencimento: hoje,
      });

      // Produto em estoque crítico
      await db.insert(produtos).values({
        nome: 'Óleo Motor 5W30',
        unidadeMedida: 'UN',
        precoCustoCentavos: 2500,
        precoVendaCentavos: 4500,
        estoqueAtual: 1,
        estoqueMinimo: 5,
        controlarEstoque: true,
      });

      // Meio de pagamento + O.S. parada há 5 dias
      const [meioPix] = await db
        .select()
        .from(meiosPagamento)
        .where(eq(meiosPagamento.tipo, 'PIX'))
        .limit(1);

      await db.insert(registrosVendaOs).values({
        tipoOperacao: 'SERVICO',
        status: 'EM_ANDAMENTO',
        clienteId: cli.id,
        meioPagamentoId: meioPix.id,
        subtotalCentavos: 12000,
        valorTotalCentavos: 12000,
        valorLiquidoCentavos: 12000,
        dataRegistro: '2026-12-10T10:00:00.000Z',
      });

      // 5 lançamentos no livro-caixa sem backup recente
      for (let i = 0; i < 5; i++) {
        await db.insert(livroCaixa).values({
          tipo: 'ENTRADA',
          origem: 'APORTE',
          descricao: `Entrada ${i}`,
          meioPagamentoId: meioPix.id,
          valorBrutoCentavos: 1000,
          valorLiquidoCentavos: 1000,
          dataLancamento: '2026-12-20T09:00:00.000Z',
        });
      }

      const alertas = await NotificationService.coletarAlertasOperacionais(db, {
        hoje,
        versaoInstalada: '1.1.2',
      });

      const categorias = alertas.map((a) => a.categoria);
      expect(categorias).toContain('CONTAS_PAGAR');
      expect(categorias).toContain('FIADO');
      expect(categorias).toContain('ESTOQUE');
      expect(categorias).toContain('ORDENS_SERVICO');
      expect(categorias).toContain('MEI'); // Dia 20 -> lembrete DAS
      expect(categorias).toContain('BACKUP');

      // Ativa agendamentos locais e sincroniza
      await AppSettingsService.setNotificationPreferences({
        ...DEFAULT_NOTIFICATION_PREFS,
        lembretesCelularAtivos: true,
        horarioDiario: '08:30',
      });

      const mockEnv = criarMockAdapter();
      const syncRes = await NotificationService.sincronizarAgendamentosLocais(
        db,
        mockEnv.adapter,
        { hoje },
      );

      expect(syncRes.agendados).toContain(ID_AGENDAMENTO_FINANCEIRO);
      expect(syncRes.agendados).toContain(ID_AGENDAMENTO_OPERACAO);
      expect(syncRes.agendados).toContain(ID_AGENDAMENTO_DAS_18);
      expect(syncRes.agendados).toContain(ID_AGENDAMENTO_DAS_20);
      expect(syncRes.agendados).toContain(ID_AGENDAMENTO_BACKUP_SEMANAL);
      expect(mockEnv.diarios[0]?.hora).toBe(8);
      expect(mockEnv.diarios[0]?.minuto).toBe(30);
    } finally {
      sqlite.close();
    }
  });

  it('deve deduplicar alerta imediato de estoque baixo no mesmo dia e alerta de nova versao', async () => {
    const { db, sqlite } = createTestDatabase();
    try {
      await AppSettingsService.setNotificationPreferences({
        ...DEFAULT_NOTIFICATION_PREFS,
        lembretesCelularAtivos: true,
      });

      const [prod] = await db
        .insert(produtos)
        .values({
          nome: 'Cabo USB-C Turbo',
          unidadeMedida: 'UN',
          precoCustoCentavos: 1000,
          precoVendaCentavos: 2500,
          estoqueAtual: 2,
          estoqueMinimo: 5,
          controlarEstoque: true,
        })
        .returning();

      // Garante ao menos um meio pagamento e venda para teste de teto MEI (>= 80% = R$ 65.000,00)
      const [meioPix] = await db
        .select()
        .from(meiosPagamento)
        .where(eq(meiosPagamento.tipo, 'PIX'))
        .limit(1);

      const anoAtual = new Date().getFullYear();
      const [venda] = await db
        .insert(registrosVendaOs)
        .values({
          tipoOperacao: 'VENDA',
          status: 'CONCLUIDO',
          meioPagamentoId: meioPix.id,
          subtotalCentavos: 6_600_000,
          valorTotalCentavos: 6_600_000,
          valorLiquidoCentavos: 6_600_000,
          dataRegistro: `${anoAtual}-06-15T12:00:00.000Z`,
        })
        .returning();

      await db.insert(registrosItens).values({
        registroId: venda.id,
        tipoItem: 'PRODUTO',
        produtoId: prod.id,
        descricaoSnapshot: prod.nome,
        quantidade: 1,
        precoUnitarioCentavos: 6_600_000,
        subtotalCentavos: 6_600_000,
      });

      const mockEnv = criarMockAdapter();

      // Primeira chamada dispara alerta de estoque + alerta de 80% teto MEI
      await NotificationService.avaliarEventosPosOperacao(db, [prod.id], mockEnv.adapter);
      expect(mockEnv.imediatas.length).toBe(2);
      expect(mockEnv.imediatas[0]?.rota).toBe('/(tabs)/estoque');
      expect(mockEnv.imediatas[1]?.rota).toBe('/resumo-mei');

      // Segunda chamada no mesmo dia para o mesmo produto e mesma faixa MEI NÃO repete spam!
      await NotificationService.avaliarEventosPosOperacao(db, [prod.id], mockEnv.adapter);
      expect(mockEnv.imediatas.length).toBe(2);

      // Notificação de nova versão dispara apenas 1x para a mesma versão
      const updateSnap = {
        versaoInstalada: '1.1.2',
        versaoMaisRecente: '1.3.0',
        atualizacaoDisponivel: true,
        tituloRelease: 'Versão 1.3.0',
        notasRelease: '• Novidades',
        publicadoEm: '2026-12-25T10:00:00Z',
        urlRelease: 'https://github.com/mr-reinaldo/micro-erp/releases/tag/v1.3.0',
        urlDownloadApk: null,
        tamanhoApkBytes: null,
        verificadoEm: '2026-12-25T10:05:00Z',
      };

      const enviou1 = await NotificationService.notificarNovaVersaoSeNecessario(
        updateSnap,
        mockEnv.adapter,
      );
      const enviou2 = await NotificationService.notificarNovaVersaoSeNecessario(
        updateSnap,
        mockEnv.adapter,
      );
      expect(enviou1).toBe(true);
      expect(enviou2).toBe(false);
    } finally {
      sqlite.close();
    }
  });
});
