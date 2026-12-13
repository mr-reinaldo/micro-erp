import { eq, desc } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  produtos,
  movimentacoesEstoque,
  contasPagar,
  livroCaixa,
  type TIPO_MOVIMENTO,
} from '@/database/schema';
import type { MovimentacaoEstoque } from '@/database/types';
import { addDays, nowISO, todayYMD } from '@/utils/date';

export type TipoMovimentoEstoque = (typeof TIPO_MOVIMENTO)[number];

export interface RegistrarMovimentacaoParams {
  produtoId: number;
  tipoMovimento: TipoMovimentoEstoque;
  quantidade: number;
  motivo?: string;
  registroVendaId?: number;
  fornecedorId?: number;
  custoUnitarioCentavos?: number;
  atualizarPrecoCustoProduto?: boolean;
  lancamentoFinanceiro?: {
    modo: 'NENHUM' | 'CAIXA_AVISTA' | 'CONTA_PAGAR';
    meioPagamentoId?: number;
    dataVencimentoYMD?: string;
  };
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
      atualizarPrecoCustoProduto = false,
      lancamentoFinanceiro,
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

      const agora = nowISO();
      const custoAplicado = custoUnitarioCentavos ?? produto.precoCustoCentavos;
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

      const updateFields: Record<string, unknown> = {
        updatedAt: agora,
      };
      if (produto.controlarEstoque) {
        updateFields.estoqueAtual = saldoPosterior;
      }
      if (atualizarPrecoCustoProduto && custoAplicado >= 0) {
        updateFields.precoCustoCentavos = custoAplicado;
      }
      if (fornecedorId && !produto.fornecedorPadraoId) {
        updateFields.fornecedorPadraoId = fornecedorId;
      }

      await tx
        .update(produtos)
        .set(updateFields)
        .where(eq(produtos.id, produtoId));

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
          custoUnitarioCentavos: custoAplicado,
          motivo: motivo ?? null,
          dataMovimento: agora,
          createdAt: agora,
        })
        .returning();

      const valorTotalCompraCentavos = Math.round(quantidade * custoAplicado);
      if (
        tipoMovimento === 'ENTRADA_COMPRA' &&
        lancamentoFinanceiro &&
        lancamentoFinanceiro.modo !== 'NENHUM' &&
        valorTotalCompraCentavos > 0
      ) {
        const descFinanceira = `Compra estoque: ${quantidade} ${produto.unidadeMedida} de ${produto.nome}`;
        if (lancamentoFinanceiro.modo === 'CAIXA_AVISTA' && lancamentoFinanceiro.meioPagamentoId) {
          await tx.insert(livroCaixa).values({
            tipo: 'SAIDA',
            origem: 'DESPESA_AVULSA',
            descricao: descFinanceira,
            meioPagamentoId: lancamentoFinanceiro.meioPagamentoId,
            valorBrutoCentavos: valorTotalCompraCentavos,
            taxaCentavos: 0,
            valorLiquidoCentavos: valorTotalCompraCentavos,
            dataLancamento: agora,
            createdAt: agora,
            updatedAt: agora,
          });
        } else if (lancamentoFinanceiro.modo === 'CONTA_PAGAR') {
          await tx.insert(contasPagar).values({
            fornecedorId: fornecedorId ?? produto.fornecedorPadraoId ?? null,
            descricao: descFinanceira,
            valorCentavos: valorTotalCompraCentavos,
            status: 'ABERTO',
            dataVencimento: lancamentoFinanceiro.dataVencimentoYMD || addDays(todayYMD(), 15),
            recorrenteMensal: false,
            observacoes: motivo ?? null,
            createdAt: agora,
            updatedAt: agora,
          });
        }
      }

      return kardex;
    });
  }

  async listarKardex(produtoId?: number, limit = 50): Promise<MovimentacaoEstoque[]> {
    return this.db
      .select()
      .from(movimentacoesEstoque)
      .where(produtoId ? eq(movimentacoesEstoque.produtoId, produtoId) : undefined)
      .orderBy(desc(movimentacoesEstoque.id))
      .limit(limit);
  }
}
