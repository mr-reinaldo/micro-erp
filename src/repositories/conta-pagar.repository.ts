import { eq, and, isNull, desc, like, or, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  contasPagar,
  fornecedores,
  categorias,
  livroCaixa,
  type STATUS_CONTA_PAGAR,
} from '@/database/schema';
import type { ContaPagar, NewContaPagar } from '@/database/types';
import { addMonthsYMD, nowISO, todayYMD } from '@/utils/date';

export type StatusContaPagarEnum = (typeof STATUS_CONTA_PAGAR)[number];

export interface ListarContasPagarFiltros {
  fornecedorId?: number;
  categoriaId?: number;
  status?: StatusContaPagarEnum;
  query?: string;
  limit?: number;
  offset?: number;
}

export interface ContaPagarComDetalhes extends ContaPagar {
  fornecedorNome?: string | null;
  categoriaNome?: string | null;
}

export interface BaixarPagamentoParams {
  contaId: number;
  valorPagoCentavos: number;
  meioPagamentoId: number;
  dataPagamento?: string;
  observacoes?: string;
}

export class ContaPagarRepository {
  constructor(private db: Database) {}

  async criar(dados: NewContaPagar): Promise<ContaPagar> {
    const [conta] = await this.db
      .insert(contasPagar)
      .values({
        ...dados,
        status: dados.status ?? 'ABERTO',
        recorrenteMensal: Boolean(dados.recorrenteMensal),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return conta;
  }

  async atualizar(id: number, dados: Partial<NewContaPagar>): Promise<ContaPagar | null> {
    const [atualizada] = await this.db
      .update(contasPagar)
      .set({
        ...dados,
        updatedAt: nowISO(),
      })
      .where(and(eq(contasPagar.id, id), isNull(contasPagar.deletedAt)))
      .returning();

    return atualizada ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(contasPagar)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(contasPagar.id, id), isNull(contasPagar.deletedAt)))
      .returning({ id: contasPagar.id });

    return res.length > 0;
  }

  async buscarPorId(id: number): Promise<ContaPagar | null> {
    const [conta] = await this.db
      .select()
      .from(contasPagar)
      .where(and(eq(contasPagar.id, id), isNull(contasPagar.deletedAt)))
      .limit(1);

    return conta ?? null;
  }

  async listar(filtros: ListarContasPagarFiltros = {}): Promise<ContaPagar[]> {
    const { fornecedorId, categoriaId, status, limit = 50, offset = 0 } = filtros;
    const conditions = [isNull(contasPagar.deletedAt)];

    if (fornecedorId) {
      conditions.push(eq(contasPagar.fornecedorId, fornecedorId));
    }
    if (categoriaId) {
      conditions.push(eq(contasPagar.categoriaId, categoriaId));
    }
    if (status) {
      conditions.push(eq(contasPagar.status, status));
    }

    return this.db
      .select()
      .from(contasPagar)
      .where(and(...conditions))
      .orderBy(desc(contasPagar.dataVencimento), desc(contasPagar.id))
      .limit(limit)
      .offset(offset);
  }

  async listarComDetalhes(filtros: ListarContasPagarFiltros = {}): Promise<ContaPagarComDetalhes[]> {
    const { fornecedorId, categoriaId, status, query, limit = 80, offset = 0 } = filtros;
    const conditions = [isNull(contasPagar.deletedAt)];

    if (fornecedorId) {
      conditions.push(eq(contasPagar.fornecedorId, fornecedorId));
    }
    if (categoriaId) {
      conditions.push(eq(contasPagar.categoriaId, categoriaId));
    }
    if (status) {
      conditions.push(eq(contasPagar.status, status));
    }
    if (query && query.trim().length > 0) {
      const termo = `%${query.trim()}%`;
      conditions.push(
        or(
          like(contasPagar.descricao, termo),
          like(fornecedores.nome, termo),
          like(categorias.nome, termo),
        )!,
      );
    }

    const rows = await this.db
      .select({
        conta: contasPagar,
        fornecedorNome: fornecedores.nome,
        categoriaNome: categorias.nome,
      })
      .from(contasPagar)
      .leftJoin(fornecedores, eq(contasPagar.fornecedorId, fornecedores.id))
      .leftJoin(categorias, eq(contasPagar.categoriaId, categorias.id))
      .where(and(...conditions))
      .orderBy(desc(contasPagar.dataVencimento), desc(contasPagar.id))
      .limit(limit)
      .offset(offset);

    return rows.map((r) => ({
      ...r.conta,
      fornecedorNome: r.fornecedorNome,
      categoriaNome: r.categoriaNome,
    }));
  }

  /**
   * Resumo consolidado de contas a pagar em aberto via SQL (sem limite de linhas).
   */
  async obterResumoAberto(hojeYMD = todayYMD()): Promise<{
    totalAbertoCentavos: number;
    qtdAbertas: number;
    qtdVencendoAteHoje: number;
  }> {
    const [res] = await this.db
      .select({
        totalAberto: sql<number>`coalesce(sum(${contasPagar.valorCentavos}), 0)`,
        qtdAbertas: sql<number>`count(${contasPagar.id})`,
        qtdVencendo: sql<number>`coalesce(sum(case when ${contasPagar.dataVencimento} <= ${hojeYMD} then 1 else 0 end), 0)`,
      })
      .from(contasPagar)
      .where(and(isNull(contasPagar.deletedAt), eq(contasPagar.status, 'ABERTO')));

    return {
      totalAbertoCentavos: Number(res?.totalAberto ?? 0),
      qtdAbertas: Number(res?.qtdAbertas ?? 0),
      qtdVencendoAteHoje: Number(res?.qtdVencendo ?? 0),
    };
  }

  /**
   * Registra a quitação de uma despesa/conta, gera a saída no Livro-Caixa e,
   * caso `recorrenteMensal` seja verdadeiro, agenda automaticamente a próxima competência mensal.
   */
  async pagarConta(params: BaixarPagamentoParams): Promise<ContaPagar> {
    const { contaId, valorPagoCentavos, meioPagamentoId, dataPagamento = todayYMD(), observacoes } = params;

    if (valorPagoCentavos <= 0) {
      throw new Error('O valor registrado deve ser maior que zero.');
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
        .from(contasPagar)
        .where(and(eq(contasPagar.id, contaId), isNull(contasPagar.deletedAt)))
        .limit(1);

      if (!conta) {
        throw new Error(`Conta a pagar #${contaId} não encontrada.`);
      }

      if (conta.status === 'PAGO' || conta.status === 'CANCELADO') {
        throw new Error(`Esta conta já se encontra com status '${conta.status}'.`);
      }

      const agora = nowISO();

      const [contaAtualizada] = await tx
        .update(contasPagar)
        .set({
          status: 'PAGO',
          dataPagamento: dataPagamento.slice(0, 10),
          updatedAt: agora,
        })
        .where(eq(contasPagar.id, contaId))
        .returning();

      // Lança no livro-caixa como SAIDA de PAGAMENTO_CONTA
      await tx.insert(livroCaixa).values({
        tipo: 'SAIDA',
        origem: 'PAGAMENTO_CONTA',
        descricao: `Quitação: ${conta.descricao}${observacoes ? ` (${observacoes})` : ''}`,
        meioPagamentoId,
        categoriaId: conta.categoriaId ?? null,
        contaPagarId: contaId,
        valorBrutoCentavos: valorPagoCentavos,
        taxaCentavos: 0,
        valorLiquidoCentavos: valorPagoCentavos,
        dataLancamento: dataLancamentoIso,
        createdAt: agora,
        updatedAt: agora,
      });

      // Automação de Despesa Recorrente Mensal: gera próxima competência aberta (+1 mês)
      if (conta.recorrenteMensal) {
        const proximoVencimento = addMonthsYMD(conta.dataVencimento, 1);
        await tx.insert(contasPagar).values({
          fornecedorId: conta.fornecedorId ?? null,
          categoriaId: conta.categoriaId ?? null,
          descricao: conta.descricao,
          valorCentavos: conta.valorCentavos,
          status: 'ABERTO',
          dataVencimento: proximoVencimento,
          recorrenteMensal: true,
          observacoes: conta.observacoes ?? null,
          createdAt: agora,
          updatedAt: agora,
        });
      }

      return contaAtualizada;
    });
  }
}
