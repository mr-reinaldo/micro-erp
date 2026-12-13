import { eq, desc, and, inArray, isNull, like, or, sql } from 'drizzle-orm';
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
} from '@/database/schema';
import type {
  RegistroVendaOs,
  RegistroItem,
} from '@/database/types';
import type { StatusRegistroEnum, TipoOperacaoEnum } from './venda.repository';
import { nowISO, todayYMD, addDays } from '@/utils/date';
import { calcularTaxaBps } from '@/utils/currency';

export interface ItemOrdemServicoInput {
  tipoItem: 'PRODUTO' | 'SERVICO';
  produtoId?: number;
  servicoId?: number;
  quantidade: number;
  precoUnitarioCentavos: number;
  custoUnitarioCentavos?: number;
  descontoItemCentavos?: number;
  descricaoSnapshot: string;
}

export interface CriarOrdemServicoInput {
  clienteId?: number;
  status?: StatusRegistroEnum;
  descontoCentavos?: number;
  acrescimoCentavos?: number;
  observacoes?: string;
  itens: ItemOrdemServicoInput[];
  meioPagamentoId: number;
  parcelas?: number;
  dataVencimento?: string;
}

export interface OrdemServicoCompleta extends RegistroVendaOs {
  clienteNome?: string;
  clienteTelefone?: string;
  meioPagamentoNome?: string;
  itens: RegistroItem[];
}

export interface OrdemServicoListItem extends RegistroVendaOs {
  clienteNome: string;
  clienteTelefone?: string;
  totalItens: number;
  totalServicosCentavos: number;
  totalPecasCentavos: number;
}

export class OrdemServicoRepository {
  constructor(private db: Database) {}

  /**
   * Cria uma Ordem de Serviço ou Orçamento com serviços e peças/produtos.
   */
  async criar(dados: CriarOrdemServicoInput): Promise<OrdemServicoCompleta> {
    if (!dados.itens || dados.itens.length === 0) {
      throw new Error('A ordem de serviço deve conter pelo menos um item (serviço ou peça).');
    }

    const hasServico = dados.itens.some((it) => it.tipoItem === 'SERVICO');
    const hasProduto = dados.itens.some((it) => it.tipoItem === 'PRODUTO');

    let tipoOperacao: TipoOperacaoEnum = 'SERVICO';
    if (hasServico && hasProduto) {
      tipoOperacao = 'MISTO';
    } else if (hasProduto && !hasServico) {
      tipoOperacao = 'VENDA';
    }

    const status = dados.status ?? 'ORCAMENTO';
    const desconto = dados.descontoCentavos ?? 0;
    const acrescimo = dados.acrescimoCentavos ?? 0;
    const meioPagamentoId = dados.meioPagamentoId;
    const parcelas = dados.parcelas ?? 1;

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
        throw new Error('Ordens de serviço com fiado exigem um cliente cadastrado.');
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
            const vencimento = dados.dataVencimento
              ? addDays(dados.dataVencimento, (p - 1) * 30)
              : addDays(todayYMD(), p * (meio.prazoRecebimentoDias || 30));

            await tx.insert(contasReceber).values({
              registroVendaId: registroFinal.id,
              clienteId: dados.clienteId!,
              descricao: `O.S. ${codigoFormatado} (Parcela ${p}/${parcelas})`,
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
            descricao: `O.S. ${codigoFormatado} (${meio.nome})`,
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

  async contarResumo(): Promise<{ total: number; ativas: number }> {
    const [res] = await this.db
      .select({
        total: sql<number>`count(${registrosVendaOs.id})`,
        ativas: sql<number>`coalesce(sum(case when ${registrosVendaOs.status} in ('ORCAMENTO', 'EM_ANDAMENTO') then 1 else 0 end), 0)`,
      })
      .from(registrosVendaOs)
      .where(
        and(
          isNull(registrosVendaOs.deletedAt),
          inArray(registrosVendaOs.tipoOperacao, ['SERVICO', 'MISTO']),
        ),
      );

    return {
      total: Number(res?.total ?? 0),
      ativas: Number(res?.ativas ?? 0),
    };
  }

  /**
   * Lista as ordens de serviço e orçamentos com filtros de status e busca SQL antes do LIMIT (zero N+1).
   */
  async listar(filtros: {
    status?: StatusRegistroEnum;
    clienteId?: number;
    busca?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<OrdemServicoListItem[]> {
    const { status, clienteId, busca, limit = 80, offset = 0 } = filtros;

    const conditions = [
      isNull(registrosVendaOs.deletedAt),
      inArray(registrosVendaOs.tipoOperacao, ['SERVICO', 'MISTO']),
    ];

    if (status) {
      conditions.push(eq(registrosVendaOs.status, status));
    }
    if (clienteId) {
      conditions.push(eq(registrosVendaOs.clienteId, clienteId));
    }
    if (busca && busca.trim().length > 0) {
      const termo = `%${busca.trim()}%`;
      conditions.push(
        or(
          like(registrosVendaOs.codigoRegistro, termo),
          like(clientes.nome, termo),
          like(registrosVendaOs.observacoes, termo),
        )!,
      );
    }

    const rows = await this.db
      .select({
        registro: registrosVendaOs,
        clienteNome: clientes.nome,
        clienteTelefone: clientes.telefone,
      })
      .from(registrosVendaOs)
      .leftJoin(clientes, eq(registrosVendaOs.clienteId, clientes.id))
      .where(and(...conditions))
      .orderBy(desc(registrosVendaOs.dataRegistro), desc(registrosVendaOs.id))
      .limit(limit)
      .offset(offset);

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.registro.id);
    const todosItens = await this.db
      .select()
      .from(registrosItens)
      .where(inArray(registrosItens.registroId, ids));

    const mapaItens = new Map<
      number,
      { qtd: number; servicosCentavos: number; pecasCentavos: number }
    >();
    for (const it of todosItens) {
      const acc = mapaItens.get(it.registroId) ?? {
        qtd: 0,
        servicosCentavos: 0,
        pecasCentavos: 0,
      };
      acc.qtd += 1;
      if (it.tipoItem === 'SERVICO') {
        acc.servicosCentavos += it.subtotalCentavos;
      } else {
        acc.pecasCentavos += it.subtotalCentavos;
      }
      mapaItens.set(it.registroId, acc);
    }

    return rows.map((row) => {
      const resumoItens = mapaItens.get(row.registro.id) ?? {
        qtd: 0,
        servicosCentavos: 0,
        pecasCentavos: 0,
      };
      return {
        ...row.registro,
        clienteNome: row.clienteNome ?? 'Consumidor Balcão',
        clienteTelefone: row.clienteTelefone ?? undefined,
        totalItens: resumoItens.qtd,
        totalServicosCentavos: resumoItens.servicosCentavos,
        totalPecasCentavos: resumoItens.pecasCentavos,
      };
    });
  }

  /**
   * Busca detalhes completos de uma O.S. pelo ID.
   */
  async buscarPorId(id: number): Promise<OrdemServicoCompleta | null> {
    const [row] = await this.db
      .select({
        registro: registrosVendaOs,
        clienteNome: clientes.nome,
        clienteTelefone: clientes.telefone,
        meioPagamentoNome: meiosPagamento.nome,
      })
      .from(registrosVendaOs)
      .leftJoin(clientes, eq(registrosVendaOs.clienteId, clientes.id))
      .leftJoin(meiosPagamento, eq(registrosVendaOs.meioPagamentoId, meiosPagamento.id))
      .where(and(eq(registrosVendaOs.id, id), isNull(registrosVendaOs.deletedAt)))
      .limit(1);

    if (!row) return null;

    const itens = await this.db
      .select()
      .from(registrosItens)
      .where(eq(registrosItens.registroId, id));

    return {
      ...row.registro,
      clienteNome: row.clienteNome ?? undefined,
      clienteTelefone: row.clienteTelefone ?? undefined,
      meioPagamentoNome: row.meioPagamentoNome ?? undefined,
      itens,
    };
  }

  /**
   * Altera o status da O.S. (ORCAMENTO -> EM_ANDAMENTO -> CONCLUIDO / CANCELADO).
   * - Ao sair de ORCAMENTO para EM_ANDAMENTO ou CONCLUIDO: baixa peças do estoque no Kardex.
   * - Ao transitar para CONCLUIDO: recalcula taxas do meio selecionado e lança no Caixa ou Fiado.
   * - Ao transitar para CANCELADO (vinda de EM_ANDAMENTO ou CONCLUIDO): estorna peças e financeiro.
   */
  async atualizarStatus(
    id: number,
    novoStatus: StatusRegistroEnum,
    opcoes: {
      meioPagamentoId?: number;
      parcelas?: number;
      motivo?: string;
      clienteId?: number | null;
    } = {},
  ): Promise<void> {
    return this.db.transaction(async (tx) => {
      const [registro] = await tx
        .select()
        .from(registrosVendaOs)
        .where(eq(registrosVendaOs.id, id))
        .limit(1);

      if (!registro) {
        throw new Error(`Ordem de Serviço #${id} não encontrada.`);
      }

      const statusAntigo = registro.status;
      if (statusAntigo === novoStatus) return;

      const meioId = opcoes.meioPagamentoId ?? registro.meioPagamentoId;
      const [meio] = await tx
        .select()
        .from(meiosPagamento)
        .where(eq(meiosPagamento.id, meioId))
        .limit(1);

      if (!meio) {
        throw new Error(`Meio de pagamento #${meioId} não encontrado.`);
      }

      const codigoFormatado = registro.codigoRegistro ?? `REG-${String(registro.id).padStart(6, '0')}`;
      const itens = await tx
        .select()
        .from(registrosItens)
        .where(eq(registrosItens.registroId, id));

      // 1. Saída de ORCAMENTO para operação ativa (EM_ANDAMENTO ou CONCLUIDO) -> baixa peças
      if (
        statusAntigo === 'ORCAMENTO' &&
        (novoStatus === 'EM_ANDAMENTO' || novoStatus === 'CONCLUIDO')
      ) {
        for (const item of itens) {
          if (item.tipoItem === 'PRODUTO' && item.produtoId) {
            const [prod] = await tx
              .select()
              .from(produtos)
              .where(eq(produtos.id, item.produtoId))
              .limit(1);

            if (prod && prod.controlarEstoque) {
              if (prod.estoqueAtual < item.quantidade) {
                throw new Error(
                  `Estoque insuficiente para a peça "${item.descricaoSnapshot}". Atual: ${prod.estoqueAtual}, Necessário: ${item.quantidade}`,
                );
              }

              const saldoAnterior = prod.estoqueAtual;
              const saldoPosterior = prod.estoqueAtual - item.quantidade;

              await tx.insert(movimentacoesEstoque).values({
                produtoId: prod.id,
                registroVendaId: registro.id,
                tipoMovimento: 'SAIDA_VENDA',
                quantidade: item.quantidade,
                saldoAnterior,
                saldoPosterior,
                custoUnitarioCentavos: item.custoUnitarioCentavos,
                motivo: `Utilização na O.S. ${codigoFormatado}`,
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

      // Recalcula taxas caso o meio de pagamento tenha mudado
      const taxaCalculada =
        meio.tipo === 'FIADO' || meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX'
          ? 0
          : calcularTaxaBps(registro.valorTotalCentavos, meio.taxaPercentualBps) +
            meio.taxaFixaCentavos;
      const liquidoCalculado = Math.max(0, registro.valorTotalCentavos - taxaCalculada);

      const clienteIdAplicado =
        opcoes.clienteId !== undefined ? opcoes.clienteId : registro.clienteId;

      // 2. Transição para CONCLUIDO -> lança financeiro no Caixa ou Fiado
      const parcelasAplicadas = Math.max(1, opcoes.parcelas ?? registro.parcelas ?? 1);
      if (novoStatus === 'CONCLUIDO' && statusAntigo !== 'CONCLUIDO') {
        if (meio.tipo === 'FIADO') {
          if (!clienteIdAplicado) {
            throw new Error('Fechamento no fiado exige que a O.S. tenha um cliente vinculado.');
          }

          const valorParcela = Math.floor(registro.valorTotalCentavos / parcelasAplicadas);
          const diferenca = registro.valorTotalCentavos - valorParcela * parcelasAplicadas;

          for (let p = 1; p <= parcelasAplicadas; p++) {
            const valorDestaParcela = p === parcelasAplicadas ? valorParcela + diferenca : valorParcela;
            const vencimento = addDays(todayYMD(), p * (meio.prazoRecebimentoDias || 30));

            await tx.insert(contasReceber).values({
              registroVendaId: registro.id,
              clienteId: clienteIdAplicado,
              descricao:
                parcelasAplicadas > 1
                  ? `O.S. ${codigoFormatado} (Parcela ${p}/${parcelasAplicadas})`
                  : `O.S. ${codigoFormatado} finalizada`,
              numeroParcela: p,
              totalParcelas: parcelasAplicadas,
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
            descricao: `O.S. ${codigoFormatado} (${meio.nome})`,
            meioPagamentoId: meio.id,
            registroVendaId: registro.id,
            valorBrutoCentavos: registro.valorTotalCentavos,
            taxaCentavos: taxaCalculada,
            valorLiquidoCentavos: liquidoCalculado,
            dataLancamento: nowISO(),
            createdAt: nowISO(),
            updatedAt: nowISO(),
          });
        }
      }

      // 3. Transição para CANCELADO -> devolve peças (se já baixadas) e estorna financeiro
      if (novoStatus === 'CANCELADO') {
        if (statusAntigo === 'CONCLUIDO' || statusAntigo === 'EM_ANDAMENTO') {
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
                  registroVendaId: registro.id,
                  tipoMovimento: 'ESTORNO',
                  quantidade: item.quantidade,
                  saldoAnterior,
                  saldoPosterior,
                  custoUnitarioCentavos: item.custoUnitarioCentavos,
                  motivo: `Cancelamento de O.S. ${codigoFormatado}: ${opcoes.motivo || 'Solicitado pelo lojista'}`,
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

          const parcelasVinculadas = await tx
            .select({ id: contasReceber.id })
            .from(contasReceber)
            .where(eq(contasReceber.registroVendaId, id));

          if (parcelasVinculadas.length > 0) {
            await tx
              .delete(livroCaixa)
              .where(inArray(livroCaixa.contaReceberId, parcelasVinculadas.map((p) => p.id)));
          }

          await tx.delete(livroCaixa).where(eq(livroCaixa.registroVendaId, id));

          await tx
            .update(contasReceber)
            .set({ status: 'CANCELADO', updatedAt: nowISO() })
            .where(eq(contasReceber.registroVendaId, id));
        }
      }

      await tx
        .update(registrosVendaOs)
        .set({
          status: novoStatus,
          clienteId: clienteIdAplicado,
          meioPagamentoId: meioId,
          parcelas: parcelasAplicadas,
          taxaMaquininhaCentavos: taxaCalculada,
          valorLiquidoCentavos: liquidoCalculado,
          updatedAt: nowISO(),
        })
        .where(eq(registrosVendaOs.id, id));
    });
  }

  /**
   * Atualiza itens, observações, desconto e acréscimo de uma O.S. aberta (ORCAMENTO ou EM_ANDAMENTO).
   * Caso a O.S. já esteja EM_ANDAMENTO, reconcilia atomicamente o estoque no Kardex antes de reinserir os itens.
   */
  async atualizarAberta(
    id: number,
    dados: {
      clienteId?: number | null;
      meioPagamentoId?: number;
      descontoCentavos?: number;
      acrescimoCentavos?: number;
      observacoes?: string | null;
      itens: ItemOrdemServicoInput[];
    },
  ): Promise<OrdemServicoCompleta> {
    if (!dados.itens || dados.itens.length === 0) {
      throw new Error('A ordem de serviço deve conter pelo menos um item.');
    }

    await this.db.transaction(async (tx) => {
      const [registro] = await tx
        .select()
        .from(registrosVendaOs)
        .where(and(eq(registrosVendaOs.id, id), isNull(registrosVendaOs.deletedAt)))
        .limit(1);

      if (!registro) {
        throw new Error(`Ordem de Serviço #${id} não encontrada.`);
      }

      if (registro.status === 'CONCLUIDO' || registro.status === 'CANCELADO') {
        throw new Error('Apenas ordens de serviço em Orçamento ou Em Andamento podem ter seus itens editados.');
      }

      const codigoFormatado = registro.codigoRegistro ?? `REG-${String(registro.id).padStart(6, '0')}`;
      const agora = nowISO();

      // Se estava EM_ANDAMENTO, devolve temporariamente as peças antigas ao estoque antes de reinserir
      if (registro.status === 'EM_ANDAMENTO') {
        const itensAntigos = await tx
          .select()
          .from(registrosItens)
          .where(eq(registrosItens.registroId, id));

        for (const it of itensAntigos) {
          if (it.tipoItem === 'PRODUTO' && it.produtoId) {
            const [prod] = await tx
              .select()
              .from(produtos)
              .where(eq(produtos.id, it.produtoId))
              .limit(1);

            if (prod && prod.controlarEstoque) {
              const saldoAnterior = prod.estoqueAtual;
              const saldoPosterior = prod.estoqueAtual + it.quantidade;

              await tx.insert(movimentacoesEstoque).values({
                produtoId: prod.id,
                registroVendaId: registro.id,
                tipoMovimento: 'ESTORNO',
                quantidade: it.quantidade,
                saldoAnterior,
                saldoPosterior,
                custoUnitarioCentavos: it.custoUnitarioCentavos,
                motivo: `Revisão de itens na O.S. ${codigoFormatado}`,
                dataMovimento: agora,
                createdAt: agora,
              });

              await tx
                .update(produtos)
                .set({ estoqueAtual: saldoPosterior, updatedAt: agora })
                .where(eq(produtos.id, prod.id));
            }
          }
        }
      }

      await tx.delete(registrosItens).where(eq(registrosItens.registroId, id));

      const hasServico = dados.itens.some((it) => it.tipoItem === 'SERVICO');
      const hasProduto = dados.itens.some((it) => it.tipoItem === 'PRODUTO');
      const tipoOperacao: TipoOperacaoEnum =
        hasServico && hasProduto ? 'MISTO' : hasProduto && !hasServico ? 'VENDA' : 'SERVICO';

      let subtotalCentavos = 0;
      let custoTotalCentavos = 0;

      for (const item of dados.itens) {
        if (item.quantidade <= 0) {
          throw new Error(`Quantidade inválida para o item: ${item.descricaoSnapshot}`);
        }
        const descItem = item.descontoItemCentavos ?? 0;
        const itemSubtotal = Math.max(0, Math.round(item.quantidade * item.precoUnitarioCentavos) - descItem);
        const itemCusto = Math.round(item.quantidade * (item.custoUnitarioCentavos ?? 0));
        subtotalCentavos += itemSubtotal;
        custoTotalCentavos += itemCusto;

        // Nota: caso registro.status === 'EM_ANDAMENTO', o trigger trg_baixa_estoque_venda baixa automaticamente as novas peças!
        await tx.insert(registrosItens).values({
          registroId: id,
          tipoItem: item.tipoItem,
          produtoId: item.produtoId ?? null,
          servicoId: item.servicoId ?? null,
          descricaoSnapshot: item.descricaoSnapshot,
          quantidade: item.quantidade,
          precoUnitarioCentavos: item.precoUnitarioCentavos,
          custoUnitarioCentavos: item.custoUnitarioCentavos ?? 0,
          descontoItemCentavos: descItem,
          subtotalCentavos: itemSubtotal,
          createdAt: agora,
        });
      }

      const desconto = dados.descontoCentavos ?? registro.descontoCentavos;
      const acrescimo = dados.acrescimoCentavos ?? registro.acrescimoCentavos;
      const valorTotalCentavos = Math.max(0, subtotalCentavos - desconto + acrescimo);

      const meioId = dados.meioPagamentoId ?? registro.meioPagamentoId;
      const [meio] = await tx
        .select()
        .from(meiosPagamento)
        .where(eq(meiosPagamento.id, meioId))
        .limit(1);

      const taxaMaquininhaCentavos =
        !meio || meio.tipo === 'FIADO' || meio.tipo === 'DINHEIRO' || meio.tipo === 'PIX'
          ? 0
          : calcularTaxaBps(valorTotalCentavos, meio.taxaPercentualBps) + meio.taxaFixaCentavos;
      const valorLiquidoCentavos = Math.max(0, valorTotalCentavos - taxaMaquininhaCentavos);

      await tx
        .update(registrosVendaOs)
        .set({
          tipoOperacao,
          clienteId: dados.clienteId !== undefined ? dados.clienteId : registro.clienteId,
          meioPagamentoId: meioId,
          subtotalCentavos,
          descontoCentavos: desconto,
          acrescimoCentavos: acrescimo,
          valorTotalCentavos,
          custoTotalCentavos,
          taxaMaquininhaCentavos,
          valorLiquidoCentavos,
          observacoes: dados.observacoes !== undefined ? dados.observacoes : registro.observacoes,
          updatedAt: agora,
        })
        .where(eq(registrosVendaOs.id, id));
    });

    const atualizada = await this.buscarPorId(id);
    if (!atualizada) {
      throw new Error('Falha ao recarregar Ordem de Serviço atualizada.');
    }
    return atualizada;
  }

  /**
   * Soft-delete de O.S. em orçamento ou já cancelada.
   */
  async excluir(id: number): Promise<void> {
    const [registro] = await this.db
      .select()
      .from(registrosVendaOs)
      .where(eq(registrosVendaOs.id, id))
      .limit(1);

    if (!registro) {
      throw new Error(`Ordem de Serviço #${id} não encontrada.`);
    }

    if (registro.status === 'CONCLUIDO' || registro.status === 'EM_ANDAMENTO') {
      throw new Error(
        'Não é possível excluir uma O.S. ativa ou concluída diretamente. Cancele-a primeiro para estornar o estoque e valores.',
      );
    }

    await this.db
      .update(registrosVendaOs)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(eq(registrosVendaOs.id, id));
  }
}
