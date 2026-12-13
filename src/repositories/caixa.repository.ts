import { eq, and, desc, gte, lte, isNull, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { livroCaixa, meiosPagamento, type TIPO_CAIXA, type ORIGEM_CAIXA } from '@/database/schema';
import type { LancamentoCaixa, NewLancamentoCaixa } from '@/database/types';
import { nowISO, startOfDayISO, endOfDayISO } from '@/utils/date';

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

export interface FechamentoMeioPagamento {
  meioPagamentoId: number;
  meioNome: string;
  meioTipo: string;
  totalEntradasCentavos: number;
  totalSaidasCentavos: number;
  saldoLiquidoCentavos: number;
  totalLancamentos: number;
}

export interface PontoFluxoDiario {
  dataYMD: string;
  labelDia: string;
  entradasCentavos: number;
  saidasCentavos: number;
  saldoDiaCentavos: number;
}

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export class CaixaRepository {
  constructor(private db: Database) {}

  async registrar(dados: NewLancamentoCaixa): Promise<LancamentoCaixa> {
    const bruto = dados.valorBrutoCentavos;
    const taxa = dados.taxaCentavos ?? 0;
    const liquido = dados.valorLiquidoCentavos ?? bruto - taxa;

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
    const conditions = [isNull(livroCaixa.deletedAt)];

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

    return this.db
      .select()
      .from(livroCaixa)
      .where(and(...conditions))
      .orderBy(desc(livroCaixa.dataLancamento), desc(livroCaixa.id))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Consolida o resumo financeiro (entradas, saídas, taxas e saldo líquido) de um período.
   */
  async obterResumoPeriodo(dataInicio?: string, dataFim?: string): Promise<ResumoCaixa> {
    const conditions = [isNull(livroCaixa.deletedAt)];
    if (dataInicio) {
      conditions.push(gte(livroCaixa.dataLancamento, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(livroCaixa.dataLancamento, dataFim));
    }

    const [resultado] = await this.db
      .select({
        totalEntradas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'ENTRADA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalSaidas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'SAIDA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalTaxas: sql<number>`coalesce(sum(${livroCaixa.taxaCentavos}), 0)`,
      })
      .from(livroCaixa)
      .where(and(...conditions));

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

  /**
   * Retorna os últimos N dias de movimentação para o gráfico diário do Painel.
   */
  async obterFluxoUltimosDias(dias = 7): Promise<PontoFluxoDiario[]> {
    const hoje = new Date();
    const inicioJanela = new Date(hoje);
    inicioJanela.setDate(hoje.getDate() - (dias - 1));

    const lancamentos = await this.listar({
      dataInicio: startOfDayISO(inicioJanela),
      dataFim: endOfDayISO(hoje),
      limit: 2000,
    });

    const mapa = new Map<string, { entradas: number; saidas: number; label: string }>();

    for (let i = 0; i < dias; i++) {
      const d = new Date(inicioJanela);
      d.setDate(inicioJanela.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      mapa.set(key, {
        entradas: 0,
        saidas: 0,
        label: i === dias - 1 ? 'Hoje' : DIAS_CURTOS[d.getDay()],
      });
    }

    for (const l of lancamentos) {
      const dt = new Date(l.dataLancamento);
      if (isNaN(dt.getTime())) continue;
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const day = String(dt.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const bucket = mapa.get(key);
      if (bucket) {
        if (l.tipo === 'ENTRADA') {
          bucket.entradas += l.valorLiquidoCentavos;
        } else {
          bucket.saidas += l.valorLiquidoCentavos;
        }
      }
    }

    const serie: PontoFluxoDiario[] = [];
    for (const [dataYMD, val] of mapa.entries()) {
      serie.push({
        dataYMD,
        labelDia: val.label,
        entradasCentavos: val.entradas,
        saidasCentavos: val.saidas,
        saldoDiaCentavos: val.entradas - val.saidas,
      });
    }
    return serie;
  }

  /**
   * Consolida o fechamento de caixa detalhado por meio de pagamento (Dinheiro, Pix, Cartão, etc.)
   */
  async obterFechamentoPorMeioPagamento(
    dataInicio?: string,
    dataFim?: string,
  ): Promise<FechamentoMeioPagamento[]> {
    const conditions = [isNull(livroCaixa.deletedAt)];
    if (dataInicio) {
      conditions.push(gte(livroCaixa.dataLancamento, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(livroCaixa.dataLancamento, dataFim));
    }

    const rows = await this.db
      .select({
        meioPagamentoId: livroCaixa.meioPagamentoId,
        meioNome: meiosPagamento.nome,
        meioTipo: meiosPagamento.tipo,
        totalEntradas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'ENTRADA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalSaidas: sql<number>`coalesce(sum(case when ${livroCaixa.tipo} = 'SAIDA' then ${livroCaixa.valorLiquidoCentavos} else 0 end), 0)`,
        totalLancamentos: sql<number>`count(${livroCaixa.id})`,
      })
      .from(livroCaixa)
      .innerJoin(meiosPagamento, eq(livroCaixa.meioPagamentoId, meiosPagamento.id))
      .where(and(...conditions))
      .groupBy(livroCaixa.meioPagamentoId, meiosPagamento.nome, meiosPagamento.tipo);

    return rows.map((r) => {
      const totalEntradasCentavos = Number(r.totalEntradas);
      const totalSaidasCentavos = Number(r.totalSaidas);
      return {
        meioPagamentoId: r.meioPagamentoId,
        meioNome: r.meioNome,
        meioTipo: r.meioTipo,
        totalEntradasCentavos,
        totalSaidasCentavos,
        saldoLiquidoCentavos: totalEntradasCentavos - totalSaidasCentavos,
        totalLancamentos: Number(r.totalLancamentos),
      };
    });
  }

  /**
   * Remove/estorna um lançamento avulso do livro-caixa.
   * Lançamentos automáticos gerados por vendas devem ser cancelados via estorno da venda.
   */
  async removerLancamento(id: number): Promise<boolean> {
    const [lancamento] = await this.db
      .select()
      .from(livroCaixa)
      .where(eq(livroCaixa.id, id))
      .limit(1);

    if (!lancamento) {
      throw new Error(`Lançamento #${id} não encontrado.`);
    }

    if (lancamento.registroVendaId) {
      throw new Error(
        'Este lançamento foi gerado por uma venda. Para estorná-lo, cancele a venda correspondente no Histórico de Vendas.',
      );
    }

    const res = await this.db
      .delete(livroCaixa)
      .where(eq(livroCaixa.id, id))
      .returning({ id: livroCaixa.id });

    return res.length > 0;
  }
}
