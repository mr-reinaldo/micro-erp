import { eq, desc, and, isNull, gte, lte, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  registrosVendaOs,
  registrosItens,
  meiosPagamento,
  livroCaixa,
  contasReceber,
  produtos,
  movimentacoesEstoque,
  clientes,
  type STATUS_REGISTRO,
  type TIPO_OPERACAO,
} from '@/database/schema';
import type {
  RegistroVendaOs,
  RegistroItem,
} from '@/database/types';
import { nowISO, todayYMD, addDays } from '@/utils/date';
import { calcularTaxaBps } from '@/utils/currency';

export type StatusRegistroEnum = (typeof STATUS_REGISTRO)[number];
export type TipoOperacaoEnum = (typeof TIPO_OPERACAO)[number];

export interface ItemVendaInput {
  tipoItem: 'PRODUTO' | 'SERVICO';
  produtoId?: number;
  servicoId?: number;
  quantidade: number;
  precoUnitarioCentavos: number;
  custoUnitarioCentavos?: number;
  descontoItemCentavos?: number;
  descricaoSnapshot: string;
}

export interface PagamentoVendaInput {
  meioPagamentoId: number;
  parcelas?: number;
  dataVencimento?: string;
}

export interface CriarVendaInput {
  clienteId?: number;
  tipoOperacao?: TipoOperacaoEnum;
  status?: StatusRegistroEnum;
  descontoCentavos?: number;
  acrescimoCentavos?: number;
  observacoes?: string;
  itens: ItemVendaInput[];
  pagamento: PagamentoVendaInput;
}

export interface VendaCompleta extends RegistroVendaOs {
  itens: RegistroItem[];
}

export interface VendaHistoricoItem extends RegistroVendaOs {
  clienteNome: string;
  meioPagamentoNome: string;
  meioPagamentoTipo: string;
  totalItens: number;
}

export interface IndicadoresVendasPeriodo {
  quantidadeVendas: number;
  faturamentoBrutoCentavos: number;
  faturamentoLiquidoCentavos: number;
  custoTotalCentavos: number;
  lucroBrutoCentavos: number;
}

export class VendaRepository {
  constructor(private db: Database) {}

  /**
   * Cria uma venda/ordem de serviço atômica com cálculo de snapshots, itens,
   * baixa de estoque (via trigger) e geração automática de financeiro (Caixa ou Fiado).
   */
  async criar(dados: CriarVendaInput): Promise<VendaCompleta> {
    if (!dados.itens || dados.itens.length === 0) {
      throw new Error('A venda deve conter pelo menos um item.');
    }

    const tipoOperacao = dados.tipoOperacao ?? 'VENDA';
    const status = dados.status ?? 'CONCLUIDO';
    const desconto = dados.descontoCentavos ?? 0;
    const acrescimo = dados.acrescimoCentavos ?? 0;
    const meioPagamentoId = dados.pagamento.meioPagamentoId;

    return this.db.transaction(async (tx) => {
      const [meio] = await tx
        .select()
        .from(meiosPagamento)
        .where(eq(meiosPagamento.id, meioPagamentoId))
        .limit(1);

      if (!meio) {
        throw new Error(`Meio de pagamento #${meioPagamentoId} não encontrado.`);
      }

      if (meio.tipo === 'FIADO' && !dados.clienteId) {
        throw new Error('Vendas com fiado exigem a seleção de um cliente.');
      }

      let subtotalCentavos = 0;
      let custoTotalCentavos = 0;

      for (const item of dados.itens) {
        if (item.quantidade <= 0) {
          throw new Error(`Quantidade inválida para o item: ${item.descricaoSnapshot}`);
        }
        const itemSubtotal = Math.round(item.quantidade * item.precoUnitarioCentavos);
        const itemCusto = Math.round(item.quantidade * (item.custoUnitarioCentavos ?? 0));
        subtotalCentavos += itemSubtotal;
        custoTotalCentavos += itemCusto;
      }

      const valorTotalCentavos = Math.max(0, subtotalCentavos - desconto + acrescimo);

      const taxaMaquininhaCentavos =
        meio.tipo === 'FIADO' || meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX'
          ? 0
          : calcularTaxaBps(valorTotalCentavos, meio.taxaPercentualBps) + meio.taxaFixaCentavos;

      const valorLiquidoCentavos = Math.max(0, valorTotalCentavos - taxaMaquininhaCentavos);
      const parcelas = dados.pagamento.parcelas ?? 1;

      const [registro] = await tx
        .insert(registrosVendaOs)
        .values({
          tipoOperacao,
          status,
          clienteId: dados.clienteId ?? null,
          meioPagamentoId,
          parcelas,
          subtotalCentavos,
          descontoCentavos: desconto,
          acrescimoCentavos: acrescimo,
          valorTotalCentavos,
          custoTotalCentavos,
          taxaMaquininhaCentavos,
          valorLiquidoCentavos,
          observacoes: dados.observacoes ?? null,
          dataRegistro: nowISO(),
          createdAt: nowISO(),
          updatedAt: nowISO(),
        })
        .returning();

      const itensCriados: RegistroItem[] = [];
      for (const item of dados.itens) {
        const itemSubtotal = Math.round(item.quantidade * item.precoUnitarioCentavos);

        const [itemCriado] = await tx
          .insert(registrosItens)
          .values({
            registroId: registro.id,
            tipoItem: item.tipoItem,
            produtoId: item.produtoId ?? null,
            servicoId: item.servicoId ?? null,
            descricaoSnapshot: item.descricaoSnapshot,
            quantidade: item.quantidade,
            precoUnitarioCentavos: item.precoUnitarioCentavos,
            custoUnitarioCentavos: item.custoUnitarioCentavos ?? 0,
            descontoItemCentavos: item.descontoItemCentavos ?? 0,
            subtotalCentavos: itemSubtotal,
            createdAt: nowISO(),
          })
          .returning();

        itensCriados.push(itemCriado);
      }

      // Recarrega codigoRegistro gerado pelo trigger trg_registros_auto_codigo
      const [registroComCodigo] = await tx
        .select()
        .from(registrosVendaOs)
        .where(eq(registrosVendaOs.id, registro.id))
        .limit(1);

      const registroFinal = registroComCodigo ?? registro;

      if (status === 'CONCLUIDO') {
        const codigoFormatado =
          registroFinal.codigoRegistro ?? `REG-${String(registroFinal.id).padStart(6, '0')}`;

        if (meio.tipo === 'FIADO') {
          const valorParcela = Math.floor(valorTotalCentavos / parcelas);
          const diferenca = valorTotalCentavos - valorParcela * parcelas;

          for (let p = 1; p <= parcelas; p++) {
            const valorDestaParcela = p === parcelas ? valorParcela + diferenca : valorParcela;
            const vencimento = dados.pagamento.dataVencimento
              ? addDays(dados.pagamento.dataVencimento, (p - 1) * 30)
              : addDays(todayYMD(), p * (meio.prazoRecebimentoDias || 30));

            await tx.insert(contasReceber).values({
              registroVendaId: registroFinal.id,
              clienteId: dados.clienteId!,
              descricao: `Venda ${codigoFormatado} (Parcela ${p}/${parcelas})`,
              numeroParcela: p,
              totalParcelas: parcelas,
              valorOriginalCentavos: valorDestaParcela,
              valorPagoCentavos: 0,
              dataVencimento: vencimento,
              status: 'ABERTO',
              createdAt: nowISO(),
              updatedAt: nowISO(),
            });
          }
        } else {
          await tx.insert(livroCaixa).values({
            tipo: 'ENTRADA',
            origem: 'VENDA_AVISTA',
            descricao: `Venda ${codigoFormatado} (${meio.nome})`,
            meioPagamentoId: meio.id,
            registroVendaId: registroFinal.id,
            valorBrutoCentavos: valorTotalCentavos,
            taxaCentavos: taxaMaquininhaCentavos,
            valorLiquidoCentavos,
            dataLancamento: nowISO(),
            createdAt: nowISO(),
            updatedAt: nowISO(),
          });
        }
      }

      return {
        ...registroFinal,
        itens: itensCriados,
      };
    });
  }

  async buscarPorId(id: number): Promise<VendaCompleta | null> {
    const [registro] = await this.db
      .select()
      .from(registrosVendaOs)
      .where(and(eq(registrosVendaOs.id, id), isNull(registrosVendaOs.deletedAt)))
      .limit(1);

    if (!registro) return null;

    const itens = await this.db
      .select()
      .from(registrosItens)
      .where(eq(registrosItens.registroId, id));

    return {
      ...registro,
      itens,
    };
  }

  async listar(
    filtros: {
      clienteId?: number;
      status?: StatusRegistroEnum;
      dataInicio?: string;
      dataFim?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<RegistroVendaOs[]> {
    const { clienteId, status, dataInicio, dataFim, limit = 50, offset = 0 } = filtros;
    const conditions = [isNull(registrosVendaOs.deletedAt)];

    if (clienteId) {
      conditions.push(eq(registrosVendaOs.clienteId, clienteId));
    }
    if (status) {
      conditions.push(eq(registrosVendaOs.status, status));
    }
    if (dataInicio) {
      conditions.push(gte(registrosVendaOs.dataRegistro, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(registrosVendaOs.dataRegistro, dataFim));
    }

    return this.db
      .select()
      .from(registrosVendaOs)
      .where(and(...conditions))
      .orderBy(desc(registrosVendaOs.dataRegistro), desc(registrosVendaOs.id))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Consolida faturamento bruto/líquido, custos e lucro bruto real das operações concluídas no período.
   */
  async obterIndicadoresPeriodo(
    dataInicio?: string,
    dataFim?: string,
  ): Promise<IndicadoresVendasPeriodo> {
    const conditions = [
      isNull(registrosVendaOs.deletedAt),
      eq(registrosVendaOs.status, 'CONCLUIDO'),
    ];
    if (dataInicio) {
      conditions.push(gte(registrosVendaOs.dataRegistro, dataInicio));
    }
    if (dataFim) {
      conditions.push(lte(registrosVendaOs.dataRegistro, dataFim));
    }

    const [res] = await this.db
      .select({
        qtd: sql<number>`count(${registrosVendaOs.id})`,
        bruto: sql<number>`coalesce(sum(${registrosVendaOs.valorTotalCentavos}), 0)`,
        liquido: sql<number>`coalesce(sum(${registrosVendaOs.valorLiquidoCentavos}), 0)`,
        custo: sql<number>`coalesce(sum(${registrosVendaOs.custoTotalCentavos}), 0)`,
      })
      .from(registrosVendaOs)
      .where(and(...conditions));

    const quantidadeVendas = Number(res?.qtd ?? 0);
    const faturamentoBrutoCentavos = Number(res?.bruto ?? 0);
    const faturamentoLiquidoCentavos = Number(res?.liquido ?? 0);
    const custoTotalCentavos = Number(res?.custo ?? 0);

    return {
      quantidadeVendas,
      faturamentoBrutoCentavos,
      faturamentoLiquidoCentavos,
      custoTotalCentavos,
      lucroBrutoCentavos: faturamentoLiquidoCentavos - custoTotalCentavos,
    };
  }

  /**
   * Cancela/estorna uma venda atômica: devolve os itens ao estoque via Kardex,
   * reverte todos os lançamentos financeiros gerados (incluindo baixas parciais de fiado)
   * e marca o status da venda como CANCELADO.
   */
  async cancelar(
    vendaId: number,
    motivo: string = 'Estorno solicitado pelo operador',
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [venda] = await tx
        .select()
        .from(registrosVendaOs)
        .where(eq(registrosVendaOs.id, vendaId))
        .limit(1);

      if (!venda) {
        throw new Error(`Venda #${vendaId} não encontrada.`);
      }

      if (venda.status === 'CANCELADO') {
        throw new Error('Esta venda já está cancelada.');
      }

      const itens = await tx
        .select()
        .from(registrosItens)
        .where(eq(registrosItens.registroId, vendaId));

      const codigoFormatado = venda.codigoRegistro ?? `REG-${String(venda.id).padStart(6, '0')}`;

      // 1. Devolve produtos ao estoque (se não era orçamento) e registra Kardex
      if (venda.status !== 'ORCAMENTO') {
        for (const item of itens) {
          if (item.tipoItem === 'PRODUTO' && item.produtoId) {
            const [prod] = await tx
              .select()
              .from(produtos)
              .where(eq(produtos.id, item.produtoId))
              .limit(1);

            if (prod && prod.controlarEstoque) {
              const saldoAnterior = prod.estoqueAtual;
              const saldoPosterior = prod.estoqueAtual + item.quantidade;

              await tx.insert(movimentacoesEstoque).values({
                produtoId: prod.id,
                registroVendaId: venda.id,
                tipoMovimento: 'ESTORNO',
                quantidade: item.quantidade,
                saldoAnterior,
                saldoPosterior,
                custoUnitarioCentavos: item.custoUnitarioCentavos,
                motivo: `Estorno de venda ${codigoFormatado}: ${motivo}`,
                createdAt: nowISO(),
              });

              await tx
                .update(produtos)
                .set({
                  estoqueAtual: saldoPosterior,
                  updatedAt: nowISO(),
                })
                .where(eq(produtos.id, prod.id));
            }
          }
        }
      }

      // 2. Localiza parcelas de fiado vinculadas para estornar eventuais baixas parciais no caixa
      const parcelasVinculadas = await tx
        .select({ id: contasReceber.id })
        .from(contasReceber)
        .where(eq(contasReceber.registroVendaId, vendaId));

      if (parcelasVinculadas.length > 0) {
        const idsParcelas = parcelasVinculadas.map((p) => p.id);
        await tx.delete(livroCaixa).where(inArray(livroCaixa.contaReceberId, idsParcelas));
      }

      // 3. Estorna financeiro direto do livro-caixa e cancela contas a receber
      await tx.delete(livroCaixa).where(eq(livroCaixa.registroVendaId, vendaId));

      await tx
        .update(contasReceber)
        .set({
          status: 'CANCELADO',
          updatedAt: nowISO(),
        })
        .where(eq(contasReceber.registroVendaId, vendaId));

      // 4. Marca status da venda como CANCELADO
      await tx
        .update(registrosVendaOs)
        .set({
          status: 'CANCELADO',
          observacoes: venda.observacoes
            ? `${venda.observacoes} | Cancelamento: ${motivo}`
            : `Cancelamento: ${motivo}`,
          updatedAt: nowISO(),
        })
        .where(eq(registrosVendaOs.id, vendaId));

      return true;
    });
  }

  async contarHistorico(): Promise<number> {
    const [res] = await this.db
      .select({ total: sql<number>`count(${registrosVendaOs.id})` })
      .from(registrosVendaOs)
      .where(
        and(
          isNull(registrosVendaOs.deletedAt),
          inArray(registrosVendaOs.status, ['CONCLUIDO', 'CANCELADO']),
        ),
      );
    return Number(res?.total ?? 0);
  }

  /**
   * Lista o histórico de vendas completo com cliente, forma de pagamento e total de itens (zero N+1).
   */
  async listarHistorico(filtros: { limit?: number; offset?: number } = {}): Promise<VendaHistoricoItem[]> {
    const { limit = 80, offset = 0 } = filtros;

    const rows = await this.db
      .select({
        venda: registrosVendaOs,
        clienteNome: clientes.nome,
        meioPagamentoNome: meiosPagamento.nome,
        meioPagamentoTipo: meiosPagamento.tipo,
      })
      .from(registrosVendaOs)
      .leftJoin(clientes, eq(registrosVendaOs.clienteId, clientes.id))
      .leftJoin(meiosPagamento, eq(registrosVendaOs.meioPagamentoId, meiosPagamento.id))
      .where(
        and(
          isNull(registrosVendaOs.deletedAt),
          inArray(registrosVendaOs.status, ['CONCLUIDO', 'CANCELADO']),
        ),
      )
      .orderBy(desc(registrosVendaOs.dataRegistro), desc(registrosVendaOs.id))
      .limit(limit)
      .offset(offset);

    if (rows.length === 0) return [];

    const vendaIds = rows.map((r) => r.venda.id);
    const totaisItens = await this.db
      .select({
        registroId: registrosItens.registroId,
        totalQtd: sql<number>`coalesce(sum(${registrosItens.quantidade}), 0)`,
      })
      .from(registrosItens)
      .where(inArray(registrosItens.registroId, vendaIds))
      .groupBy(registrosItens.registroId);

    const mapaQtd = new Map<number, number>();
    for (const ti of totaisItens) {
      mapaQtd.set(ti.registroId, Number(ti.totalQtd ?? 0));
    }

    return rows.map((r) => ({
      ...r.venda,
      clienteNome: r.clienteNome ?? 'Consumidor Final',
      meioPagamentoNome: r.meioPagamentoNome ?? 'Outro',
      meioPagamentoTipo: r.meioPagamentoTipo ?? 'OUTRO',
      totalItens: mapaQtd.get(r.venda.id) ?? 0,
    }));
  }
}
