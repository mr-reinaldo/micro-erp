import { eq, and, isNull, desc } from 'drizzle-orm';
import type { Database } from '@/database';
import { contasReceber, livroCaixa, type STATUS_CONTA_RECEBER } from '@/database/schema';
import type { ContaReceber, NewContaReceber } from '@/database/types';
import { nowISO, todayYMD } from '@/utils/date';

export type StatusContaReceberEnum = (typeof STATUS_CONTA_RECEBER)[number];

export interface ListarContasReceberFiltros {
  clienteId?: number;
  status?: StatusContaReceberEnum;
  limit?: number;
  offset?: number;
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
      .orderBy(desc(contasReceber.dataVencimento))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Registra a baixa total ou parcial de uma parcela a receber e gera o lançamento no Livro-Caixa.
   */
  async baixarParcela(params: BaixarRecebimentoParams): Promise<ContaReceber> {
    const { contaId, valorPagoCentavos, meioPagamentoId, dataPagamento = todayYMD(), observacoes } = params;

    if (valorPagoCentavos <= 0) {
      throw new Error('O valor pago deve ser maior que zero.');
    }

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

      const novoTotalPago = conta.valorPagoCentavos + valorPagoCentavos;
      const novoRestante = Math.max(0, conta.valorOriginalCentavos - novoTotalPago);
      const novoStatus: StatusContaReceberEnum = novoRestante === 0 ? 'PAGO' : 'PARCIAL';

      // 1. Atualiza conta a receber
      const [contaAtualizada] = await tx
        .update(contasReceber)
        .set({
          valorPagoCentavos: novoTotalPago,
          status: novoStatus,
          dataUltimoPagamento: dataPagamento,
          updatedAt: nowISO(),
        })
        .where(eq(contasReceber.id, contaId))
        .returning();

      // 2. Lança no livro-caixa como ENTRADA de RECEBIMENTO_FIADO
      await tx.insert(livroCaixa).values({
        tipo: 'ENTRADA',
        origem: 'RECEBIMENTO_FIADO',
        descricao: `Recebimento Fiado - Parcela ${conta.numeroParcela}/${conta.totalParcelas}${observacoes ? ` (${observacoes})` : ''}`,
        meioPagamentoId,
        valorBrutoCentavos: valorPagoCentavos,
        taxaCentavos: 0,
        valorLiquidoCentavos: valorPagoCentavos,
        dataLancamento: dataPagamento,
        contaReceberId: contaId,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      });

      return contaAtualizada;
    });
  }
}
