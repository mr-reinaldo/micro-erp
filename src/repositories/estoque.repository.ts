import { eq, desc } from 'drizzle-orm';
import type { Database } from '@/database';
import { produtos, movimentacoesEstoque, type TIPO_MOVIMENTO } from '@/database/schema';
import type { MovimentacaoEstoque } from '@/database/types';
import { nowISO } from '@/utils/date';

export type TipoMovimentoEstoque = (typeof TIPO_MOVIMENTO)[number];

export interface RegistrarMovimentacaoParams {
  produtoId: number;
  tipoMovimento: TipoMovimentoEstoque;
  quantidade: number;
  motivo?: string;
  registroVendaId?: number;
  fornecedorId?: number;
  custoUnitarioCentavos?: number;
}

export class EstoqueRepository {
  constructor(private db: Database) {}

  /**
   * Registra uma movimentação atômica no Kardex e atualiza o saldo do produto.
   */
  async registrarMovimentacao(params: RegistrarMovimentacaoParams): Promise<MovimentacaoEstoque> {
    const {
      produtoId,
      tipoMovimento,
      quantidade,
      motivo,
      registroVendaId,
      fornecedorId,
      custoUnitarioCentavos,
    } = params;

    if (quantidade <= 0) {
      throw new Error('A quantidade da movimentação deve ser estritamente positiva.');
    }

    return this.db.transaction(async (tx) => {
      const [produto] = await tx
        .select()
        .from(produtos)
        .where(eq(produtos.id, produtoId))
        .limit(1);

      if (!produto) {
        throw new Error(`Produto #${produtoId} não encontrado.`);
      }

      const saldoAnterior = produto.estoqueAtual;
      let saldoPosterior = saldoAnterior;

      if (
        tipoMovimento === 'ENTRADA_COMPRA' ||
        tipoMovimento === 'AJUSTE_POSITIVO' ||
        tipoMovimento === 'ESTORNO'
      ) {
        saldoPosterior = saldoAnterior + quantidade;
      } else if (tipoMovimento === 'SAIDA_VENDA' || tipoMovimento === 'AJUSTE_NEGATIVO') {
        saldoPosterior = saldoAnterior - quantidade;
      }

      if (produto.controlarEstoque) {
        await tx
          .update(produtos)
          .set({
            estoqueAtual: saldoPosterior,
            updatedAt: nowISO(),
          })
          .where(eq(produtos.id, produtoId));
      }

      const [kardex] = await tx
        .insert(movimentacoesEstoque)
        .values({
          produtoId,
          fornecedorId: fornecedorId ?? null,
          registroVendaId: registroVendaId ?? null,
          tipoMovimento,
          quantidade,
          saldoAnterior,
          saldoPosterior,
          custoUnitarioCentavos: custoUnitarioCentavos ?? produto.precoCustoCentavos,
          motivo: motivo ?? null,
          dataMovimento: nowISO(),
          createdAt: nowISO(),
        })
        .returning();

      return kardex;
    });
  }

  async listarKardex(produtoId?: number, limit = 50): Promise<MovimentacaoEstoque[]> {
    const query = this.db
      .select()
      .from(movimentacoesEstoque)
      .orderBy(desc(movimentacoesEstoque.createdAt))
      .limit(limit);

    if (produtoId) {
      query.where(eq(movimentacoesEstoque.produtoId, produtoId));
    }

    return query;
  }
}
