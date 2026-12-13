import { eq, and, isNull, desc, like, or, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { clientes, contasReceber, livroCaixa, type STATUS_CONTA_RECEBER } from '@/database/schema';
import type { ContaReceber, NewContaReceber } from '@/database/types';
import { nowISO, todayYMD } from '@/utils/date';

export type StatusContaReceberEnum = (typeof STATUS_CONTA_RECEBER)[number];

export interface ListarContasReceberFiltros {
  clienteId?: number;
  status?: StatusContaReceberEnum;
  filtroGrupo?: 'ABERTO' | 'PAGO' | 'TODOS';
  query?: string;
  limit?: number;
  offset?: number;
}

export interface ContaReceberComCliente extends ContaReceber {
  clienteNome: string;
  clienteTelefone?: string | null;
}

export interface ResumoClienteFiadoView {
  clienteId: number;
  nome: string;
  telefone: string | null;
  limiteFiadoCentavos: number;
  parcelasAbertas: number;
  saldoDevedorCentavos: number;
  proximoVencimento: string | null;
}

export interface BaixarRecebimentoParams {
  contaId: number;
  valorPagoCentavos: number;
  meioPagamentoId: number;
  dataPagamento?: string;
  observacoes?: string;
}

export class ContaReceberRepository {
  constructor(private db: Database) {}

  async criar(dados: NewContaReceber): Promise<ContaReceber> {
    const [conta] = await this.db
      .insert(contasReceber)
      .values({
        ...dados,
        valorPagoCentavos: dados.valorPagoCentavos ?? 0,
        status: dados.status ?? 'ABERTO',
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return conta;
  }

  async buscarPorId(id: number): Promise<ContaReceber | null> {
    const [conta] = await this.db
      .select()
      .from(contasReceber)
      .where(and(eq(contasReceber.id, id), isNull(contasReceber.deletedAt)))
      .limit(1);

    return conta ?? null;
  }

  async listar(filtros: ListarContasReceberFiltros = {}): Promise<ContaReceber[]> {
    const { clienteId, status, limit = 50, offset = 0 } = filtros;
    const conditions = [isNull(contasReceber.deletedAt)];

    if (clienteId) {
      conditions.push(eq(contasReceber.clienteId, clienteId));
    }
    if (status) {
      conditions.push(eq(contasReceber.status, status));
    }

    return this.db
      .select()
      .from(contasReceber)
      .where(and(...conditions))
      .orderBy(desc(contasReceber.dataVencimento), desc(contasReceber.id))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Lista contas a receber já unidas aos dados do cliente com busca textual e paginação SQL.
   */
  async listarComCliente(filtros: ListarContasReceberFiltros = {}): Promise<ContaReceberComCliente[]> {
    const { clienteId, status, filtroGrupo, query, limit = 80, offset = 0 } = filtros;
    const conditions = [isNull(contasReceber.deletedAt)];

    if (clienteId) {
      conditions.push(eq(contasReceber.clienteId, clienteId));
    }
    if (status) {
      conditions.push(eq(contasReceber.status, status));
    } else if (filtroGrupo === 'ABERTO') {
      conditions.push(or(eq(contasReceber.status, 'ABERTO'), eq(contasReceber.status, 'PARCIAL'))!);
    } else if (filtroGrupo === 'PAGO') {
      conditions.push(eq(contasReceber.status, 'PAGO'));
    }

    if (query && query.trim().length > 0) {
      const termo = `%${query.trim()}%`;
      conditions.push(
        or(
          like(clientes.nome, termo),
          like(contasReceber.descricao, termo),
        )!,
      );
    }

    const rows = await this.db
      .select({
        conta: contasReceber,
        clienteNome: clientes.nome,
        clienteTelefone: clientes.telefone,
      })
      .from(contasReceber)
      .leftJoin(clientes, eq(contasReceber.clienteId, clientes.id))
      .where(and(...conditions))
      .orderBy(desc(contasReceber.dataVencimento), desc(contasReceber.id))
      .limit(limit)
      .offset(offset);

    return rows.map((r) => ({
      ...r.conta,
      clienteNome: r.clienteNome ?? 'Cliente não identificado',
      clienteTelefone: r.clienteTelefone,
    }));
  }

  /**
   * Consome diretamente a SQL View analítica `vw_clientes_fiado` definida no schema.sql.
   */
  async listarDevedoresViaView(limit = 100): Promise<ResumoClienteFiadoView[]> {
    const rows = await this.db.all<{
      cliente_id: number;
      nome: string;
      telefone: string | null;
      limite_fiado_centavos: number;
      parcelas_abertas: number;
      saldo_devedor_centavos: number;
      proximo_vencimento: string | null;
    }>(sql`SELECT cliente_id, nome, telefone, limite_fiado_centavos, parcelas_abertas, saldo_devedor_centavos, proximo_vencimento FROM vw_clientes_fiado LIMIT ${limit}`);

    return rows.map((r) => ({
      clienteId: Number(r.cliente_id),
      nome: r.nome,
      telefone: r.telefone,
      limiteFiadoCentavos: Number(r.limite_fiado_centavos),
      parcelasAbertas: Number(r.parcelas_abertas),
      saldoDevedorCentavos: Number(r.saldo_devedor_centavos),
      proximoVencimento: r.proximo_vencimento,
    }));
  }

  async cancelarParcela(contaId: number): Promise<void> {
    await this.db
      .update(contasReceber)
      .set({
        status: 'CANCELADO',
        updatedAt: nowISO(),
      })
      .where(eq(contasReceber.id, contaId));
  }

  /**
   * Resumo consolidado via SQL sem truncamento de paginação (usado no Painel e no Hub Mais).
   */
  async obterResumoAberto(hojeYMD = todayYMD()): Promise<{
    totalAbertoCentavos: number;
    qtdParcelasAbertas: number;
    qtdClientesDevedores: number;
    qtdVencendoAteHoje: number;
  }> {
    const [res] = await this.db
      .select({
        totalAberto: sql<number>`coalesce(sum(${contasReceber.valorOriginalCentavos} - ${contasReceber.valorPagoCentavos}), 0)`,
        qtdAbertas: sql<number>`count(${contasReceber.id})`,
        qtdClientes: sql<number>`count(distinct ${contasReceber.clienteId})`,
        qtdVencendo: sql<number>`coalesce(sum(case when ${contasReceber.dataVencimento} <= ${hojeYMD} then 1 else 0 end), 0)`,
      })
      .from(contasReceber)
      .where(
        and(
          isNull(contasReceber.deletedAt),
          or(eq(contasReceber.status, 'ABERTO'), eq(contasReceber.status, 'PARCIAL'))!,
        ),
      );

    return {
      totalAbertoCentavos: Number(res?.totalAberto ?? 0),
      qtdParcelasAbertas: Number(res?.qtdAbertas ?? 0),
      qtdClientesDevedores: Number(res?.qtdClientes ?? 0),
      qtdVencendoAteHoje: Number(res?.qtdVencendo ?? 0),
    };
  }

  /**
   * Registra a baixa total ou parcial de uma parcela a receber e gera o lançamento no Livro-Caixa.
   */
  async baixarParcela(params: BaixarRecebimentoParams): Promise<ContaReceber> {
    const { contaId, valorPagoCentavos, meioPagamentoId, dataPagamento = todayYMD(), observacoes } = params;

    if (valorPagoCentavos <= 0) {
      throw new Error('O valor pago deve ser maior que zero.');
    }

    const dataLancamentoIso =
      /^\d{4}-\d{2}-\d{2}$/.test(dataPagamento) && dataPagamento !== todayYMD()
        ? `${dataPagamento}T12:00:00.000Z`
        : /^\d{4}-\d{2}-\d{2}$/.test(dataPagamento)
        ? nowISO()
        : dataPagamento;

    return this.db.transaction(async (tx) => {
      const [conta] = await tx
        .select()
        .from(contasReceber)
        .where(and(eq(contasReceber.id, contaId), isNull(contasReceber.deletedAt)))
        .limit(1);

      if (!conta) {
        throw new Error(`Conta a receber #${contaId} não encontrada.`);
      }

      if (conta.status === 'PAGO' || conta.status === 'CANCELADO') {
        throw new Error(`Esta conta já se encontra com status '${conta.status}'.`);
      }

      const restanteAtual = Math.max(0, conta.valorOriginalCentavos - conta.valorPagoCentavos);
      if (valorPagoCentavos > restanteAtual) {
        throw new Error('O valor informado excede o saldo pendente desta parcela.');
      }

      const novoTotalPago = conta.valorPagoCentavos + valorPagoCentavos;
      const novoRestante = Math.max(0, conta.valorOriginalCentavos - novoTotalPago);
      const novoStatus: StatusContaReceberEnum = novoRestante === 0 ? 'PAGO' : 'PARCIAL';

      // 1. Atualiza conta a receber
      const [contaAtualizada] = await tx
        .update(contasReceber)
        .set({
          valorPagoCentavos: novoTotalPago,
          status: novoStatus,
          dataUltimoPagamento: dataPagamento.slice(0, 10),
          updatedAt: nowISO(),
        })
        .where(eq(contasReceber.id, contaId))
        .returning();

      // 2. Lança no livro-caixa como ENTRADA de RECEBIMENTO_FIADO com timestamp ISO completo
      await tx.insert(livroCaixa).values({
        tipo: 'ENTRADA',
        origem: 'RECEBIMENTO_FIADO',
        descricao: `Recebimento Fiado - Parcela ${conta.numeroParcela}/${conta.totalParcelas}${observacoes ? ` (${observacoes})` : ''}`,
        meioPagamentoId,
        valorBrutoCentavos: valorPagoCentavos,
        taxaCentavos: 0,
        valorLiquidoCentavos: valorPagoCentavos,
        dataLancamento: dataLancamentoIso,
        contaReceberId: contaId,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      });

      return contaAtualizada;
    });
  }
}
