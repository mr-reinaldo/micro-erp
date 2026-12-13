import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  auditLog,
  clientes,
  contasReceber,
  registrosVendaOs,
  type ACAO_AUDIT,
} from '@/database/schema';
import type { AuditLog, Cliente, ContaReceber, RegistroVendaOs } from '@/database/types';
import { nowISO } from '@/utils/date';

export type AcaoAuditEnum = (typeof ACAO_AUDIT)[number];

export interface ListarAuditLogFiltros {
  tabela?: string;
  acao?: AcaoAuditEnum;
  limit?: number;
  offset?: number;
}

export interface RelatorioPortabilidadeCliente {
  exportadoEm: string;
  baseLegal: string;
  titular: Cliente;
  registrosOperacoes: RegistroVendaOs[];
  parcelasFiado: ContaReceber[];
  trilhaAuditoriaTitular: AuditLog[];
}

export class AuditLogRepository {
  constructor(private db: Database) {}

  async contarTotal(filtros: Pick<ListarAuditLogFiltros, 'tabela' | 'acao'> = {}): Promise<number> {
    const conditions = [];
    if (filtros.tabela) {
      conditions.push(eq(auditLog.tabela, filtros.tabela));
    }
    if (filtros.acao) {
      conditions.push(eq(auditLog.acao, filtros.acao));
    }

    const [res] = await this.db
      .select({ total: sql<number>`count(${auditLog.id})` })
      .from(auditLog)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return Number(res?.total ?? 0);
  }

  async listar(filtros: ListarAuditLogFiltros = {}): Promise<AuditLog[]> {
    const { tabela, acao, limit = 80, offset = 0 } = filtros;
    const conditions = [];

    if (tabela) {
      conditions.push(eq(auditLog.tabela, tabela));
    }
    if (acao) {
      conditions.push(eq(auditLog.acao, acao));
    }

    return this.db
      .select()
      .from(auditLog)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditLog.id))
      .limit(limit)
      .offset(offset);
  }

  /**
   * LGPD Art. 18, incisos II e V (Acesso e Portabilidade dos Dados Pessoais):
   * Consolida todos os dados cadastrais, histórico de operações, parcelas e logs do titular
   * e registra o evento `EXPORT` na própria trilha de auditoria.
   */
  async gerarPortabilidadeTitular(clienteId: number): Promise<RelatorioPortabilidadeCliente> {
    const [titular] = await this.db
      .select()
      .from(clientes)
      .where(and(eq(clientes.id, clienteId), isNull(clientes.deletedAt)))
      .limit(1);

    if (!titular) {
      throw new Error(`Titular #${clienteId} não encontrado.`);
    }

    const [operacoes, parcelas, logs] = await Promise.all([
      this.db
        .select()
        .from(registrosVendaOs)
        .where(and(eq(registrosVendaOs.clienteId, clienteId), isNull(registrosVendaOs.deletedAt)))
        .orderBy(desc(registrosVendaOs.dataRegistro)),
      this.db
        .select()
        .from(contasReceber)
        .where(and(eq(contasReceber.clienteId, clienteId), isNull(contasReceber.deletedAt)))
        .orderBy(desc(contasReceber.dataVencimento)),
      this.db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.tabela, 'clientes'), eq(auditLog.registroId, clienteId)))
        .orderBy(desc(auditLog.id)),
    ]);

    const exportadoEm = nowISO();

    await this.db.insert(auditLog).values({
      tabela: 'clientes',
      registroId: clienteId,
      acao: 'EXPORT',
      dadosAlterados: JSON.stringify({
        tipo: 'portabilidade_lgpd_art_18',
        operacoes: operacoes.length,
        parcelas: parcelas.length,
        exportadoEm,
      }),
      createdAt: exportadoEm,
    });

    return {
      exportadoEm,
      baseLegal: 'Lei nº 13.709/2018 (LGPD) · Art. 18, II e V e Art. 37',
      titular,
      registrosOperacoes: operacoes,
      parcelasFiado: parcelas,
      trilhaAuditoriaTitular: logs,
    };
  }
}
