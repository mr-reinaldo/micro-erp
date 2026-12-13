import { eq, and, isNull, like, or, asc, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { clientes, contasReceber, auditLog } from '@/database/schema';
import type { Cliente, NewCliente } from '@/database/types';
import { cleanDocument } from '@/utils/document';
import { cleanPhone } from '@/utils/phone';
import { nowISO, todayYMD } from '@/utils/date';

export interface ListarClientesFiltros {
  query?: string;
  apenasComFiado?: boolean;
  limit?: number;
  offset?: number;
}

export interface ClienteComResumoFiado extends Cliente {
  saldoDevedorCentavos: number;
  parcelasAbertas: number;
  temParcelaVencida: boolean;
}

export class ClienteRepository {
  constructor(private db: Database) {}

  private async registrarAudit(
    acao: 'INSERT' | 'UPDATE' | 'DELETE' | 'EXPORT',
    registroId: number | null,
    detalhe: Record<string, unknown>,
  ) {
    try {
      await this.db.insert(auditLog).values({
        tabela: 'clientes',
        registroId,
        acao,
        dadosAlterados: JSON.stringify(detalhe),
        createdAt: nowISO(),
      });
    } catch {
      // Não bloqueia transação principal em ambientes de teste isolados
    }
  }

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

  async contarAtivos(): Promise<number> {
    const [res] = await this.db
      .select({ total: sql<number>`count(${clientes.id})` })
      .from(clientes)
      .where(isNull(clientes.deletedAt));
    return Number(res?.total ?? 0);
  }

  /**
   * Lista clientes já enriquecidos com saldo devedor de fiado e indicador de atraso.
   * Filtra devedores diretamente via SQL antes do LIMIT para não perder clientes em bases grandes.
   */
  async listarComResumoFiado(filtros: ListarClientesFiltros = {}): Promise<ClienteComResumoFiado[]> {
    const hoje = todayYMD();
    const contas = await this.db
      .select()
      .from(contasReceber)
      .where(
        and(
          isNull(contasReceber.deletedAt),
          or(eq(contasReceber.status, 'ABERTO'), eq(contasReceber.status, 'PARCIAL'))!,
        ),
      );

    const mapa = new Map<number, { saldo: number; qtd: number; vencida: boolean }>();
    for (const c of contas) {
      const rest = Math.max(0, c.valorOriginalCentavos - c.valorPagoCentavos);
      if (rest <= 0) continue;
      const atual = mapa.get(c.clienteId) ?? { saldo: 0, qtd: 0, vencida: false };
      atual.saldo += rest;
      atual.qtd += 1;
      if (c.dataVencimento < hoje) {
        atual.vencida = true;
      }
      mapa.set(c.clienteId, atual);
    }

    if (filtros.apenasComFiado && mapa.size === 0) {
      return [];
    }

    const conditions = [isNull(clientes.deletedAt)];
    if (filtros.apenasComFiado) {
      conditions.push(inArray(clientes.id, Array.from(mapa.keys())));
    }

    if (filtros.query && filtros.query.trim().length > 0) {
      const termo = `%${filtros.query.trim()}%`;
      const docLimpo = cleanDocument(filtros.query);
      const telLimpo = cleanPhone(filtros.query);

      const searchOrs = [like(clientes.nome, termo), like(clientes.apelido, termo)];
      if (docLimpo.length >= 3) {
        searchOrs.push(like(clientes.documento, `%${docLimpo}%`));
      }
      if (telLimpo.length >= 3) {
        searchOrs.push(like(clientes.telefone, `%${telLimpo}%`));
      }
      conditions.push(or(...searchOrs)!);
    }

    const base = await this.db
      .select()
      .from(clientes)
      .where(and(...conditions))
      .orderBy(asc(clientes.nome))
      .limit(filtros.limit ?? 200)
      .offset(filtros.offset ?? 0);

    return base.map((cli) => {
      const info = mapa.get(cli.id);
      return {
        ...cli,
        saldoDevedorCentavos: info?.saldo ?? 0,
        parcelasAbertas: info?.qtd ?? 0,
        temParcelaVencida: info?.vencida ?? false,
      };
    });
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

    await this.registrarAudit('INSERT', novoCliente.id, {
      consentimentoLgpd: !!novoCliente.consentimentoLgpdEm,
    });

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

    if (atualizado) {
      await this.registrarAudit('UPDATE', id, {
        camposAtualizados: Object.keys(dados),
      });
    }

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

    if (res.length > 0) {
      await this.registrarAudit('DELETE', id, { tipo: 'soft_delete' });
    }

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

    if (res.length > 0) {
      await this.registrarAudit('DELETE', id, { tipo: 'anonimizacao_lgpd_art_18' });
    }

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

    if (res.length > 0) {
      await this.registrarAudit('UPDATE', id, { tipo: 'consentimento_lgpd' });
    }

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
