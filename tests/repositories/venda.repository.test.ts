import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { VendaRepository } from '@/repositories/venda.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';

describe('Repository: VendaRepository (Orquestração Transacional)', () => {
  let vendaRepo: VendaRepository;
  let produtoRepo: ProdutoRepository;
  let clienteRepo: ClienteRepository;
  let caixaRepo: CaixaRepository;
  let contaReceberRepo: ContaReceberRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    vendaRepo = new VendaRepository(db);
    produtoRepo = new ProdutoRepository(db);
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
});
