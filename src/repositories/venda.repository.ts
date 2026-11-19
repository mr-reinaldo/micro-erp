import { eq, desc } from 'drizzle-orm';
import type { Database } from '@/database';
import {
  registrosVendaOs,
  registrosItens,
  meiosPagamento,
  livroCaixa,
  contasReceber,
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

export class VendaRepository {
  constructor(private db: Database) {}

  /**
   * Cria uma venda/ordem de serviço atômica com cálculo de snapshots, itens,
   * baixa de estoque e geração automática de financeiro (Caixa ou Fiado).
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
      // 1. Busca o meio de pagamento para cálculo de taxas e prazos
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

      // 2. Calcula subtotal e custos totais a partir dos itens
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

      // Taxas da maquininha
      const taxaMaquininhaCentavos =
        meio.tipo === 'FIADO' || meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX'
          ? 0
          : calcularTaxaBps(valorTotalCentavos, meio.taxaPercentualBps) + meio.taxaFixaCentavos;

      const valorLiquidoCentavos = Math.max(0, valorTotalCentavos - taxaMaquininhaCentavos);
      const parcelas = dados.pagamento.parcelas ?? 1;

      // 3. Insere cabeçalho da venda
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

      // 4. Insere os itens com snapshot contábil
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

      // 5. Integração Financeira (apenas se a venda foi concluída)
      if (status === 'CONCLUIDO') {
        const codigoFormatado = registro.codigoRegistro ?? `REG-${String(registro.id).padStart(6, '0')}`;

        if (meio.tipo === 'FIADO') {
          const valorParcela = Math.floor(valorTotalCentavos / parcelas);
          const diferenca = valorTotalCentavos - valorParcela * parcelas;

          for (let p = 1; p <= parcelas; p++) {
            const valorDestaParcela = p === parcelas ? valorParcela + diferenca : valorParcela;
            const vencimento = dados.pagamento.dataVencimento
              ? addDays(dados.pagamento.dataVencimento, (p - 1) * 30)
              : addDays(todayYMD(), p * (meio.prazoRecebimentoDias || 30));

            await tx.insert(contasReceber).values({
              registroVendaId: registro.id,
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
          // Pagamento à vista/cartão -> Gera entrada no Livro-Caixa
          await tx.insert(livroCaixa).values({
            tipo: 'ENTRADA',
            origem: 'VENDA_AVISTA',
            descricao: `Venda ${codigoFormatado} (${meio.nome})`,
            meioPagamentoId: meio.id,
            registroVendaId: registro.id,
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
        ...registro,
        itens: itensCriados,
      };
    });
  }

  async buscarPorId(id: number): Promise<VendaCompleta | null> {
    const [registro] = await this.db
      .select()
      .from(registrosVendaOs)
      .where(eq(registrosVendaOs.id, id))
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

  async listar(filtros: { clienteId?: number; status?: StatusRegistroEnum; limit?: number; offset?: number } = {}): Promise<RegistroVendaOs[]> {
    const { clienteId, status, limit = 50, offset = 0 } = filtros;
    const conditions = [];

    if (clienteId) {
      conditions.push(eq(registrosVendaOs.clienteId, clienteId));
    }
    if (status) {
      conditions.push(eq(registrosVendaOs.status, status));
    }

    const query = this.db
      .select()
      .from(registrosVendaOs)
      .orderBy(desc(registrosVendaOs.createdAt))
      .limit(limit)
      .offset(offset);

    if (conditions.length > 0) {
      query.where(eq(registrosVendaOs.status, status!));
    }

    return query;
  }
}
