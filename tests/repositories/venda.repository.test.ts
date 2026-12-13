import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { VendaRepository } from '@/repositories/venda.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ServicoRepository } from '@/repositories/servico.repository';

describe('Repository: VendaRepository (Orquestração Transacional)', () => {
  let vendaRepo: VendaRepository;
  let produtoRepo: ProdutoRepository;
  let servicoRepo: ServicoRepository;
  let clienteRepo: ClienteRepository;
  let caixaRepo: CaixaRepository;
  let contaReceberRepo: ContaReceberRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    vendaRepo = new VendaRepository(db);
    produtoRepo = new ProdutoRepository(db);
    servicoRepo = new ServicoRepository(db);
    clienteRepo = new ClienteRepository(db);
    caixaRepo = new CaixaRepository(db);
    contaReceberRepo = new ContaReceberRepository(db);
  });

  it('deve realizar venda a vista com itens, baixa de estoque e entrada no caixa com desconto de taxa', async () => {
    // 1. Cria produto com estoque inicial 20
    const produto = await produtoRepo.criar({
      nome: 'Camiseta Algodão',
      precoCustoCentavos: 2000,
      precoVendaCentavos: 5000, // R$ 50,00
      estoqueAtual: 20,
      controlarEstoque: true,
    });

    // 2. Realiza venda de 2 unidades no Cartão de Débito (meio 3, taxa 1,49% = 149 bps)
    const venda = await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: produto.id,
          descricaoSnapshot: 'Camiseta Algodão M',
          quantidade: 2,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 2000,
        },
      ],
      pagamento: {
        meioPagamentoId: 3, // Cartão de Débito
      },
    });

    expect(venda.id).toBeDefined();
    // Subtotal: 2 * 5000 = 10000 (R$ 100,00)
    expect(venda.subtotalCentavos).toBe(10000);
    expect(venda.valorTotalCentavos).toBe(10000);
    // Taxa da maquininha: 1,49% de 10000 = 149 centavos
    expect(venda.taxaMaquininhaCentavos).toBe(149);
    // Valor Líquido: 10000 - 149 = 9851 centavos (R$ 98,51)
    expect(venda.valorLiquidoCentavos).toBe(9851);
    expect(venda.itens.length).toBe(1);
    expect(venda.itens[0].descricaoSnapshot).toBe('Camiseta Algodão M');

    // 3. Verifica baixa de estoque do produto (20 - 2 = 18)
    const produtoAtualizado = await produtoRepo.buscarPorId(produto.id);
    expect(produtoAtualizado?.estoqueAtual).toBe(18);

    // 4. Verifica entrada correspondente no Livro-Caixa
    const lancamentos = await caixaRepo.listar({ origem: 'VENDA_AVISTA' });
    expect(lancamentos.length).toBe(1);
    expect(lancamentos[0].valorBrutoCentavos).toBe(10000);
    expect(lancamentos[0].taxaCentavos).toBe(149);
    expect(lancamentos[0].valorLiquidoCentavos).toBe(9851);
  });

  it('deve realizar venda fiada, exigir cliente e gerar contas a receber sem entrar no caixa', async () => {
    const cliente = await clienteRepo.criar({
      nome: 'Severino Silva',
      limiteFiadoCentavos: 100000,
    });

    const produto = await produtoRepo.criar({
      nome: 'Cerveja Lata 350ml',
      precoVendaCentavos: 600, // R$ 6,00
      estoqueAtual: 100,
    });

    // Venda de 10 cervejas = R$ 60,00 (6000 centavos) parcelado em 2x no Fiado (meio 5)
    const venda = await vendaRepo.criar({
      clienteId: cliente.id,
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: produto.id,
          descricaoSnapshot: 'Cerveja Lata 350ml',
          quantidade: 10,
          precoUnitarioCentavos: 600,
        },
      ],
      pagamento: {
        meioPagamentoId: 5, // Fiado / Caderneta
        parcelas: 2,
      },
    });

    expect(venda.valorTotalCentavos).toBe(6000);

    // Verifica que NÃO houve entrada imediata no caixa
    const caixa = await caixaRepo.listar({ origem: 'VENDA_AVISTA' });
    expect(caixa.length).toBe(0);

    // Verifica que gerou 2 parcelas em contas_receber de R$ 30,00 (3000 centavos) cada
    const parcelas = await contaReceberRepo.listar({ clienteId: cliente.id });
    expect(parcelas.length).toBe(2);
    expect(parcelas[0].valorOriginalCentavos).toBe(3000);
    expect(parcelas[1].valorOriginalCentavos).toBe(3000);
    expect(parcelas[0].status).toBe('ABERTO');
  });

  it('deve rejeitar venda fiada se nenhum cliente for fornecido', async () => {
    const produto = await produtoRepo.criar({
      nome: 'Item Qualquer',
      precoVendaCentavos: 1000,
      estoqueAtual: 10,
    });

    expect(
      vendaRepo.criar({
        tipoOperacao: 'VENDA',
        status: 'CONCLUIDO',
        itens: [
          {
            tipoItem: 'PRODUTO',
            produtoId: produto.id,
            descricaoSnapshot: 'Item Qualquer',
            quantidade: 1,
            precoUnitarioCentavos: 1000,
          },
        ],
        pagamento: {
          meioPagamentoId: 5, // Fiado
        },
      }),
    ).rejects.toThrow('Vendas com fiado exigem a seleção de um cliente.');
  });

  it('deve buscar venda por id com todos os itens anexados', async () => {
    const p1 = await produtoRepo.criar({ nome: 'Pão Francês', precoVendaCentavos: 100, estoqueAtual: 50 });
    const p2 = await produtoRepo.criar({ nome: 'Manteiga', precoVendaCentavos: 800, estoqueAtual: 20 });

    const criada = await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: p1.id,
          descricaoSnapshot: 'Pão Francês 10 un',
          quantidade: 10,
          precoUnitarioCentavos: 100,
        },
        {
          tipoItem: 'PRODUTO',
          produtoId: p2.id,
          descricaoSnapshot: 'Manteiga 200g',
          quantidade: 1,
          precoUnitarioCentavos: 800,
        },
      ],
      pagamento: {
        meioPagamentoId: 1, // Dinheiro
      },
    });

    const buscada = await vendaRepo.buscarPorId(criada.id);
    expect(buscada).not.toBeNull();
    expect(buscada?.itens.length).toBe(2);
    expect(buscada?.valorTotalCentavos).toBe(1800); // 1000 + 800
  });

  it('deve cancelar/estornar uma venda, devolvendo produtos ao estoque e estornando caixa', async () => {
    // 1. Cria produto com estoque 10
    const produto = await produtoRepo.criar({
      nome: 'Suco Natural',
      precoCustoCentavos: 300,
      precoVendaCentavos: 1000,
      estoqueAtual: 10,
      controlarEstoque: true,
    });

    // 2. Realiza venda de 3 unidades no Dinheiro
    const venda = await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: produto.id,
          descricaoSnapshot: 'Suco Natural 500ml',
          quantidade: 3,
          precoUnitarioCentavos: 1000,
        },
      ],
      pagamento: {
        meioPagamentoId: 1, // Dinheiro
      },
    });

    // Verifica que o estoque baixou para 7
    let prodAtual = await produtoRepo.buscarPorId(produto.id);
    expect(prodAtual?.estoqueAtual).toBe(7);

    // Verifica saldo no caixa de R$ 30,00
    let resumoCaixa = await caixaRepo.obterResumoPeriodo();
    expect(resumoCaixa.totalEntradasCentavos).toBe(3000);

    // 3. Estorna a venda
    const cancelado = await vendaRepo.cancelar(venda.id, 'Cliente desistiu');
    expect(cancelado).toBe(true);

    // 4. Verifica que o estoque foi devolvido para 10
    prodAtual = await produtoRepo.buscarPorId(produto.id);
    expect(prodAtual?.estoqueAtual).toBe(10);

    // 5. Verifica que a venda está marcada como CANCELADO
    const vendaCancelada = await vendaRepo.buscarPorId(venda.id);
    expect(vendaCancelada?.status).toBe('CANCELADO');

    // 6. Verifica que o lançamento no livro-caixa foi removido/estornado
    resumoCaixa = await caixaRepo.obterResumoPeriodo();
    expect(resumoCaixa.totalEntradasCentavos).toBe(0);
  });

  it('deve listar histórico de vendas completas', async () => {
    const p = await produtoRepo.criar({ nome: 'Biscoito', precoVendaCentavos: 500, estoqueAtual: 20 });
    await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [{ tipoItem: 'PRODUTO', produtoId: p.id, descricaoSnapshot: 'Biscoito', quantidade: 2, precoUnitarioCentavos: 500 }],
      pagamento: { meioPagamentoId: 2 }, // PIX
    });

    const historico = await vendaRepo.listarHistorico();
    expect(historico.length).toBeGreaterThan(0);
    expect(historico[0].meioPagamentoNome.toUpperCase()).toBe('PIX');
    expect(historico[0].totalItens).toBe(2);
  });

  it('deve realizar venda mista de produto e servico e estornar com sucesso', async () => {
    // 1. Cria produto (Óleo de Motor, R$ 40,00, 10 em estoque)
    const produto = await produtoRepo.criar({
      nome: 'Óleo de Motor 5W30',
      precoCustoCentavos: 2500,
      precoVendaCentavos: 4000,
      estoqueAtual: 10,
      controlarEstoque: true,
    });

    // 2. Cria serviço (Troca de Óleo e Filtro, R$ 50,00)
    const servico = await servicoRepo.criar({
      nome: 'Mão de Obra Troca de Óleo',
      valorPadraoCentavos: 5000,
      custoEstimadoCentavos: 1000,
      garantiaDias: 30,
    });

    // 3. Realiza venda mista: 1 Óleo (4000) + 1 Serviço (5000) = Total 9000 (R$ 90,00)
    const venda = await vendaRepo.criar({
      tipoOperacao: 'VENDA',
      status: 'CONCLUIDO',
      itens: [
        {
          tipoItem: 'PRODUTO',
          produtoId: produto.id,
          descricaoSnapshot: 'Óleo de Motor 5W30',
          quantidade: 1,
          precoUnitarioCentavos: 4000,
          custoUnitarioCentavos: 2500,
        },
        {
          tipoItem: 'SERVICO',
          servicoId: servico.id,
          descricaoSnapshot: 'Mão de Obra Troca de Óleo',
          quantidade: 1,
          precoUnitarioCentavos: 5000,
          custoUnitarioCentavos: 1000,
        },
      ],
      pagamento: {
        meioPagamentoId: 2, // PIX
      },
    });

    expect(venda.id).toBeDefined();
    expect(venda.valorTotalCentavos).toBe(9000);
    expect(venda.itens.length).toBe(2);

    // Produto teve estoque reduzido de 10 para 9
    const prodAtual = await produtoRepo.buscarPorId(produto.id);
    expect(prodAtual?.estoqueAtual).toBe(9);

    // Caixa recebeu R$ 90,00
    const resumoCaixa = await caixaRepo.obterResumoPeriodo();
    expect(resumoCaixa.totalEntradasCentavos).toBe(9000);

    // 4. Estorna a venda mista
    const estornado = await vendaRepo.cancelar(venda.id, 'Cliente solicitou cancelamento');
    expect(estornado).toBe(true);

    // Estoque do produto devolvido para 10
    const prodRestaurado = await produtoRepo.buscarPorId(produto.id);
    expect(prodRestaurado?.estoqueAtual).toBe(10);

    // Caixa estornado para 0
    const resumoAposEstorno = await caixaRepo.obterResumoPeriodo();
    expect(resumoAposEstorno.totalEntradasCentavos).toBe(0);
  });

  it('deve filtrar listar() por clienteId isoladamente e estornar baixas parciais de fiado no caixa', async () => {
    const cli1 = await clienteRepo.criar({ nome: 'Cliente A' });
    const cli2 = await clienteRepo.criar({ nome: 'Cliente B' });
    const prod = await produtoRepo.criar({ nome: 'Arroz 5kg', precoCustoCentavos: 1800, precoVendaCentavos: 3000, estoqueAtual: 20 });

    const v1 = await vendaRepo.criar({
      clienteId: cli1.id,
      itens: [{ tipoItem: 'PRODUTO', produtoId: prod.id, descricaoSnapshot: 'Arroz 5kg', quantidade: 1, precoUnitarioCentavos: 3000, custoUnitarioCentavos: 1800 }],
      pagamento: { meioPagamentoId: 5 }, // Fiado
    });

    await vendaRepo.criar({
      clienteId: cli2.id,
      itens: [{ tipoItem: 'PRODUTO', produtoId: prod.id, descricaoSnapshot: 'Arroz 5kg', quantidade: 1, precoUnitarioCentavos: 3000, custoUnitarioCentavos: 1800 }],
      pagamento: { meioPagamentoId: 1 }, // Dinheiro
    });

    const vendasCli1 = await vendaRepo.listar({ clienteId: cli1.id });
    expect(vendasCli1.length).toBe(1);
    expect(vendasCli1[0].id).toBe(v1.id);

    // Faz baixa parcial de R$ 10,00 na parcela de fiado de v1
    const parcelas = await contaReceberRepo.listar({ clienteId: cli1.id });
    await contaReceberRepo.baixarParcela({
      contaId: parcelas[0].id,
      valorPagoCentavos: 1000,
      meioPagamentoId: 1,
    });

    // Caixa tinha R$ 30,00 (cli2) + R$ 10,00 (parcial cli1) = R$ 40,00
    expect((await caixaRepo.obterResumoPeriodo()).totalEntradasCentavos).toBe(4000);

    // Estorna v1 -> deve remover também o recebimento parcial de R$ 10,00 do caixa
    await vendaRepo.cancelar(v1.id, 'Erro no lançamento');
    expect((await caixaRepo.obterResumoPeriodo()).totalEntradasCentavos).toBe(3000);
  });
});
