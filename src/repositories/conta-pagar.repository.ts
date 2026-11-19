import { eq, and, isNull, desc } from 'drizzle-orm';
import type { Database } from '@/database';
import { contasPagar, livroCaixa, type STATUS_CONTA_PAGAR } from '@/database/schema';
import type { ContaPagar, NewContaPagar } from '@/database/types';
import { nowISO, todayYMD } from '@/utils/date';

export type StatusContaPagarEnum = (typeof STATUS_CONTA_PAGAR)[number];

export interface ListarContasPagarFiltros {
  fornecedorId?: number;
  categoriaId?: number;
  status?: StatusContaPagarEnum;
  limit?: number;
  offset?: number;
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
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return conta;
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
      .orderBy(desc(contasPagar.dataVencimento))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Registra a quitação de uma despesa/conta e gera a saída no Livro-Caixa.
   */
  async pagarConta(params: BaixarPagamentoParams): Promise<ContaPagar> {
    const { contaId, valorPagoCentavos, meioPagamentoId, dataPagamento = todayYMD(), observacoes } = params;

    if (valorPagoCentavos <= 0) {
      throw new Error('O valor do pagamento deve ser maior que zero.');
    }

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

      const [contaAtualizada] = await tx
        .update(contasPagar)
        .set({
          status: 'PAGO',
          dataPagamento,
          updatedAt: nowISO(),
        })
        .where(eq(contasPagar.id, contaId))
        .returning();

      // Lança no livro-caixa como SAIDA de PAGAMENTO_CONTA
      await tx.insert(livroCaixa).values({
        tipo: 'SAIDA',
        origem: 'PAGAMENTO_CONTA',
        descricao: `Pagamento: ${conta.descricao}${observacoes ? ` (${observacoes})` : ''}`,
        meioPagamentoId,
        categoriaId: conta.categoriaId ?? null,
        contaPagarId: contaId,
        valorBrutoCentavos: valorPagoCentavos,
        taxaCentavos: 0,
        valorLiquidoCentavos: valorPagoCentavos,
        dataLancamento: dataPagamento,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      });

      return contaAtualizada;
    });
  }
}
