import { eq, and, isNull, like, or, asc, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { clientes, contasReceber } from '@/database/schema';
import type { Cliente, NewCliente } from '@/database/types';
import { cleanDocument } from '@/utils/document';
import { cleanPhone } from '@/utils/phone';
import { nowISO } from '@/utils/date';

export interface ListarClientesFiltros {
  query?: string;
  limit?: number;
  offset?: number;
}

export class ClienteRepository {
  constructor(private db: Database) {}

  async listar(filtros: ListarClientesFiltros = {}): Promise<Cliente[]> {
    const { query, limit = 50, offset = 0 } = filtros;

    const conditions = [isNull(clientes.deletedAt)];

    if (query && query.trim().length > 0) {
      const termo = `%${query.trim()}%`;
      const docLimpo = cleanDocument(query);
      const telLimpo = cleanPhone(query);

      const searchOrs = [
        like(clientes.nome, termo),
        like(clientes.apelido, termo),
      ];

      if (docLimpo.length >= 3) {
        searchOrs.push(like(clientes.documento, `%${docLimpo}%`));
      }
      if (telLimpo.length >= 3) {
        searchOrs.push(like(clientes.telefone, `%${telLimpo}%`));
      }

      conditions.push(or(...searchOrs)!);
    }

    return this.db
      .select()
      .from(clientes)
      .where(and(...conditions))
      .orderBy(asc(clientes.nome))
      .limit(limit)
      .offset(offset);
  }

  async buscarPorId(id: number): Promise<Cliente | null> {
    const [cliente] = await this.db
      .select()
      .from(clientes)
      .where(and(eq(clientes.id, id), isNull(clientes.deletedAt)))
      .limit(1);

    return cliente ?? null;
  }

  async buscarPorDocumento(documento: string): Promise<Cliente | null> {
    const docLimpo = cleanDocument(documento);
    if (!docLimpo) return null;

    const [cliente] = await this.db
      .select()
      .from(clientes)
      .where(and(eq(clientes.documento, docLimpo), isNull(clientes.deletedAt)))
      .limit(1);

    return cliente ?? null;
  }

  async criar(dados: NewCliente): Promise<Cliente> {
    const docLimpo = dados.documento ? cleanDocument(dados.documento) : null;
    const telLimpo = dados.telefone ? cleanPhone(dados.telefone) : null;

    const [novoCliente] = await this.db
      .insert(clientes)
      .values({
        ...dados,
        documento: docLimpo,
        telefone: telLimpo,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return novoCliente;
  }

  async atualizar(id: number, dados: Partial<NewCliente>): Promise<Cliente | null> {
    const payload: Partial<NewCliente> = {
      ...dados,
      updatedAt: nowISO(),
    };

    if (dados.documento !== undefined) {
      payload.documento = dados.documento ? cleanDocument(dados.documento) : null;
    }
    if (dados.telefone !== undefined) {
      payload.telefone = dados.telefone ? cleanPhone(dados.telefone) : null;
    }

    const [atualizado] = await this.db
      .update(clientes)
      .set(payload)
      .where(and(eq(clientes.id, id), isNull(clientes.deletedAt)))
      .returning();

    return atualizado ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(clientes)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(clientes.id, id), isNull(clientes.deletedAt)))
      .returning({ id: clientes.id });

    return res.length > 0;
  }

  /**
   * Conformidade com LGPD (Direito ao Esquecimento).
   * Anonimiza dados pessoais do cliente sem quebrar a integridade referencial contábil.
   */
  async anonimizarLGPD(id: number): Promise<boolean> {
    const res = await this.db
      .update(clientes)
      .set({
        nome: `CLIENTE ANONIMIZADO #${id}`,
        apelido: null,
        documento: null,
        telefone: null,
        endereco: null,
        observacoes: 'Dados pessoais anonimizados conforme LGPD.',
        consentimentoLgpdEm: null,
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(eq(clientes.id, id))
      .returning({ id: clientes.id });

    return res.length > 0;
  }

  /**
   * Registra a data de consentimento do titular conforme art. 7 da LGPD.
   */
  async registrarConsentimentoLGPD(id: number): Promise<boolean> {
    const res = await this.db
      .update(clientes)
      .set({
        consentimentoLgpdEm: nowISO(),
        updatedAt: nowISO(),
      })
      .where(eq(clientes.id, id))
      .returning({ id: clientes.id });

    return res.length > 0;
  }

  /**
   * Obtém o saldo total devedor (fiado em aberto) de um cliente.
   */
  async obterSaldoDevedor(clienteId: number): Promise<number> {
    const [resultado] = await this.db
      .select({
        totalDevedor: sql<number>`coalesce(sum(${contasReceber.valorOriginalCentavos} - ${contasReceber.valorPagoCentavos}), 0)`,
      })
      .from(contasReceber)
      .where(
        and(
          eq(contasReceber.clienteId, clienteId),
          or(eq(contasReceber.status, 'ABERTO'), eq(contasReceber.status, 'PARCIAL'))!,
          isNull(contasReceber.deletedAt),
        ),
      );

    return Number(resultado?.totalDevedor ?? 0);
  }
}
