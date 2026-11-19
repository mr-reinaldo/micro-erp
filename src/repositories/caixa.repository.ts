import { eq, and, desc, gte, lte, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { livroCaixa, type TIPO_CAIXA, type ORIGEM_CAIXA } from '@/database/schema';
import type { LancamentoCaixa, NewLancamentoCaixa } from '@/database/types';
import { nowISO } from '@/utils/date';

export type TipoCaixaEnum = (typeof TIPO_CAIXA)[number];
export type OrigemCaixaEnum = (typeof ORIGEM_CAIXA)[number];

export interface ListarCaixaFiltros {
  dataInicio?: string;
  dataFim?: string;
  tipo?: TipoCaixaEnum;
  origem?: OrigemCaixaEnum;
  categoriaId?: number;
  limit?: number;
  offset?: number;
}

export interface ResumoCaixa {
  totalEntradasCentavos: number;
  totalSaidasCentavos: number;
  totalTaxasCentavos: number;
  saldoLiquidoCentavos: number;
}

export class CaixaRepository {
  constructor(private db: Database) {}

  async registrar(dados: NewLancamentoCaixa): Promise<LancamentoCaixa> {
    const bruto = dados.valorBrutoCentavos;
    const taxa = dados.taxaCentavos ?? 0;
    const liquido = dados.valorLiquidoCentavos ?? (bruto - taxa);

    const [lancamento] = await this.db
      .insert(livroCaixa)
      .values({
        ...dados,
        valorBrutoCentavos: bruto,
        taxaCentavos: taxa,
        valorLiquidoCentavos: liquido,
        dataLancamento: dados.dataLancamento ?? nowISO(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return lancamento;
  }

  async listar(filtros: ListarCaixaFiltros = {}): Promise<LancamentoCaixa[]> {
    const { dataInicio, dataFim, tipo, origem, categoriaId, limit = 50, offset = 0 } = filtros;
    const conditions = [];

    if (dataInicio) {
      conditions.push(gte(livroCaixa.dataLancamento, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(livroCaixa.dataLancamento, dataFim));
    }
    if (tipo) {
      conditions.push(eq(livroCaixa.tipo, tipo));
    }
    if (origem) {
      conditions.push(eq(livroCaixa.origem, origem));
    }
    if (categoriaId) {
      conditions.push(eq(livroCaixa.categoriaId, categoriaId));
    }

    const query = this.db
      .select()
      .from(livroCaixa)
      .orderBy(desc(livroCaixa.dataLancamento))
      .limit(limit)
      .offset(offset);

    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    return query;
  }

  /**
   * Consolida o resumo financeiro (entradas, saídas, taxas e saldo líquido) de um período.
   */
  async obterResumoPeriodo(dataInicio?: string, dataFim?: string): Promise<ResumoCaixa> {
    const conditions = [];
    if (dataInicio) {
      conditions.push(gte(livroCaixa.dataLancamento, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(livroCaixa.dataLancamento, dataFim));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [resultado] = await this.db
      .select({
        totalEntradas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'ENTRADA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalSaidas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'SAIDA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalTaxas: sql<number>`coalesce(sum(${livroCaixa.taxaCentavos}), 0)`,
      })
      .from(livroCaixa)
      .where(whereClause);

    const totalEntradasCentavos = Number(resultado?.totalEntradas ?? 0);
    const totalSaidasCentavos = Number(resultado?.totalSaidas ?? 0);
    const totalTaxasCentavos = Number(resultado?.totalTaxas ?? 0);

    return {
      totalEntradasCentavos,
      totalSaidasCentavos,
      totalTaxasCentavos,
      saldoLiquidoCentavos: totalEntradasCentavos - totalSaidasCentavos,
    };
  }
}
