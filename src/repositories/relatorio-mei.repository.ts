import { and, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  livroCaixa,
  registrosItens,
  registrosVendaOs,
} from '@/database/schema';

export const TETO_MENSAL_MEI_CENTAVOS = 675_000; // R$ 6.750,00 por mês ativo
export const TETO_ANUAL_MEI_PADRAO_CENTAVOS = 8_100_000; // R$ 81.000,00 (12 meses)

export const NOMES_MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export interface ResumoMensalMei {
  mes: number; // 1..12
  nomeMes: string;
  comercioCentavos: number;
  servicosCentavos: number;
  totalBrutoCentavos: number;
  qtdRegistros: number;
}

export interface ResumoAnualMeiDasn {
  ano: number;
  mesInicioAtividade: number; // 1..12
  mesesAtivosNoAno: number; // 1..12
  limiteAnualCentavos: number;
  restanteLimiteCentavos: number;
  excedenteLimiteCentavos: number;
  percentualLimiteUsado: number;
  alertaProximoLimite: boolean;
  ultrapassouLimite: boolean;
  receitaBrutaTotalCentavos: number;
  receitaComercioCentavos: number;
  receitaServicosCentavos: number;
  lucroLiquidoEstimadoCentavos: number;
  despesasSaidasCaixaCentavos: number;
  quantidadeVendasConcluidas: number;
  meses: ResumoMensalMei[];
}

function extrairMesRegistro(isoOrYmd: string): number {
  if (!isoOrYmd) return 1;
  // Tenta extrair o mês local se for timestamp ISO completo, ou fatia YYYY-MM
  const dt = new Date(isoOrYmd);
  if (!Number.isNaN(dt.getTime()) && isoOrYmd.includes('T')) {
    return dt.getMonth() + 1;
  }
  const sliceMes = Number(isoOrYmd.slice(5, 7));
  if (sliceMes >= 1 && sliceMes <= 12) return sliceMes;
  return 1;
}

export class RelatorioMeiRepository {
  constructor(private db: Database) {}

  /**
   * Lista todos os anos que possuem registros no banco + o ano atual em ordem decrescente.
   */
  async listarAnosDisponiveis(): Promise<number[]> {
    const anoAtual = new Date().getFullYear();
    const rows = await this.db
      .select({
        anoStr: sql<string>` DISTINCT substr(${registrosVendaOs.dataRegistro}, 1, 4) `,
      })
      .from(registrosVendaOs)
      .where(isNull(registrosVendaOs.deletedAt));

    const conjunto = new Set<number>([anoAtual]);
    for (const r of rows) {
      const n = Number(r.anoStr);
      if (Number.isInteger(n) && n >= 2000 && n <= 2100) {
        conjunto.add(n);
      }
    }

    return Array.from(conjunto).sort((a, b) => b - a);
  }

  /**
   * Consolida o faturamento bruto anual separado exatamente como exigido na
   * Declaração Anual do MEI (DASN-SIMEI):
   *  1) Receita Bruta de Comércio / Indústria (itens PRODUTO)
   *  2) Receita Bruta de Prestação de Serviços (itens SERVICO)
   *
   * Descontos ou acréscimos gerais na venda são rateados proporcionalmente para
   * garantir invariante exata em centavos: Comércio + Serviços === Total Bruto.
   */
  async obterResumoAnualDasn(
    ano: number,
    mesInicioAtividade = 1,
  ): Promise<ResumoAnualMeiDasn> {
    const mesInicioSeguro = Math.min(12, Math.max(1, Math.trunc(mesInicioAtividade)));
    const mesesAtivosNoAno = 13 - mesInicioSeguro;
    const limiteAnualCentavos = mesesAtivosNoAno * TETO_MENSAL_MEI_CENTAVOS;

    const inicioAno = `${ano}-01-01`;
    const fimAno = `${ano}-12-31T23:59:59.999Z`;

    const vendasAgregadas = await this.db
      .select({
        id: registrosVendaOs.id,
        tipoOperacao: registrosVendaOs.tipoOperacao,
        dataRegistro: registrosVendaOs.dataRegistro,
        valorTotalCentavos: registrosVendaOs.valorTotalCentavos,
        valorLiquidoCentavos: registrosVendaOs.valorLiquidoCentavos,
        custoTotalCentavos: registrosVendaOs.custoTotalCentavos,
        subProduto: sql<number>`COALESCE(SUM(CASE WHEN ${registrosItens.tipoItem} = 'PRODUTO' THEN ${registrosItens.subtotalCentavos} ELSE 0 END), 0)`,
        subServico: sql<number>`COALESCE(SUM(CASE WHEN ${registrosItens.tipoItem} = 'SERVICO' THEN ${registrosItens.subtotalCentavos} ELSE 0 END), 0)`,
      })
      .from(registrosVendaOs)
      .leftJoin(registrosItens, eq(registrosItens.registroId, registrosVendaOs.id))
      .where(
        and(
          isNull(registrosVendaOs.deletedAt),
          eq(registrosVendaOs.status, 'CONCLUIDO'),
          gte(registrosVendaOs.dataRegistro, inicioAno),
          lte(registrosVendaOs.dataRegistro, fimAno),
        ),
      )
      .groupBy(registrosVendaOs.id);

    const [saidasCaixaRow] = await this.db
      .select({
        totalSaidas: sql<number>`COALESCE(SUM(${livroCaixa.valorLiquidoCentavos}), 0)`,
      })
      .from(livroCaixa)
      .where(
        and(
          isNull(livroCaixa.deletedAt),
          eq(livroCaixa.tipo, 'SAIDA'),
          gte(livroCaixa.dataLancamento, inicioAno),
          lte(livroCaixa.dataLancamento, fimAno),
        ),
      );

    const meses: ResumoMensalMei[] = NOMES_MESES_PT.map((nomeMes, idx) => ({
      mes: idx + 1,
      nomeMes,
      comercioCentavos: 0,
      servicosCentavos: 0,
      totalBrutoCentavos: 0,
      qtdRegistros: 0,
    }));

    let receitaBrutaTotalCentavos = 0;
    let receitaComercioCentavos = 0;
    let receitaServicosCentavos = 0;
    let lucroLiquidoEstimadoCentavos = 0;

    for (const v of vendasAgregadas) {
      const total = Number(v.valorTotalCentavos ?? 0);
      const liquido = Number(v.valorLiquidoCentavos ?? 0);
      const custo = Number(v.custoTotalCentavos ?? 0);
      const subProd = Number(v.subProduto ?? 0);
      const subServ = Number(v.subServico ?? 0);
      const somaSub = subProd + subServ;

      let fatiaComercio = 0;
      let fatiaServicos = 0;

      if (somaSub <= 0) {
        if (v.tipoOperacao === 'SERVICO') {
          fatiaServicos = total;
        } else {
          fatiaComercio = total;
        }
      } else if (subServ === 0) {
        fatiaComercio = total;
      } else if (subProd === 0) {
        fatiaServicos = total;
      } else {
        fatiaComercio = Math.round((total * subProd) / somaSub);
        fatiaServicos = total - fatiaComercio;
      }

      receitaBrutaTotalCentavos += total;
      receitaComercioCentavos += fatiaComercio;
      receitaServicosCentavos += fatiaServicos;
      lucroLiquidoEstimadoCentavos += liquido - custo;

      const mesIdx = extrairMesRegistro(v.dataRegistro) - 1;
      const bucket = meses[mesIdx] ?? meses[0];
      bucket.comercioCentavos += fatiaComercio;
      bucket.servicosCentavos += fatiaServicos;
      bucket.totalBrutoCentavos += total;
      bucket.qtdRegistros += 1;
    }

    const percentualLimiteUsado =
      limiteAnualCentavos > 0
        ? Math.round((receitaBrutaTotalCentavos / limiteAnualCentavos) * 1000) / 10
        : 0;

    const restanteLimiteCentavos = Math.max(0, limiteAnualCentavos - receitaBrutaTotalCentavos);
    const excedenteLimiteCentavos = Math.max(0, receitaBrutaTotalCentavos - limiteAnualCentavos);

    return {
      ano,
      mesInicioAtividade: mesInicioSeguro,
      mesesAtivosNoAno,
      limiteAnualCentavos,
      restanteLimiteCentavos,
      excedenteLimiteCentavos,
      percentualLimiteUsado,
      alertaProximoLimite: percentualLimiteUsado >= 80 && receitaBrutaTotalCentavos <= limiteAnualCentavos,
      ultrapassouLimite: receitaBrutaTotalCentavos > limiteAnualCentavos,
      receitaBrutaTotalCentavos,
      receitaComercioCentavos,
      receitaServicosCentavos,
      lucroLiquidoEstimadoCentavos,
      despesasSaidasCaixaCentavos: Number(saidasCaixaRow?.totalSaidas ?? 0),
      quantidadeVendasConcluidas: vendasAgregadas.length,
      meses,
    };
  }
}
