import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { EstoqueRepository } from '@/repositories/estoque.repository';
import { ProdutoRepository } from '@/repositories/produto.repository';

describe('Repository: EstoqueRepository (Kardex)', () => {
  let estoqueRepo: EstoqueRepository;
  let produtoRepo: ProdutoRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    estoqueRepo = new EstoqueRepository(db);
    produtoRepo = new ProdutoRepository(db);
  });

  it('deve registrar entrada de compra e aumentar saldo do produto no Kardex', async () => {
    const produto = await produtoRepo.criar({
      nome: 'Óleo de Soja 900ml',
      estoqueAtual: 10,
      precoVendaCentavos: 700,
      controlarEstoque: true,
    });

    const mov = await estoqueRepo.registrarMovimentacao({
      produtoId: produto.id,
      tipoMovimento: 'ENTRADA_COMPRA',
      quantidade: 20,
      motivo: 'Compra NF 1234',
    });

    expect(mov.id).toBeDefined();
    expect(mov.saldoAnterior).toBe(10);
    expect(mov.saldoPosterior).toBe(30);

    const atualizado = await produtoRepo.buscarPorId(produto.id);
    expect(atualizado?.estoqueAtual).toBe(30);
  });

  it('deve registrar saida e reduzir saldo do produto no Kardex', async () => {
    const produto = await produtoRepo.criar({
      nome: 'Leite Integral 1L',
      estoqueAtual: 50,
      precoVendaCentavos: 500,
      controlarEstoque: true,
    });

    const mov = await estoqueRepo.registrarMovimentacao({
      produtoId: produto.id,
      tipoMovimento: 'SAIDA_VENDA',
      quantidade: 15,
      motivo: 'Venda balcão',
    });

    expect(mov.saldoAnterior).toBe(50);
    expect(mov.saldoPosterior).toBe(35);

    const atualizado = await produtoRepo.buscarPorId(produto.id);
    expect(atualizado?.estoqueAtual).toBe(35);
  });

  it('deve suportar quantidades fracionadas (ex: kg, metros)', async () => {
    const produto = await produtoRepo.criar({
      nome: 'Queijo Muçarela kg',
      estoqueAtual: 5.5,
      unidadeMedida: 'KG',
      precoVendaCentavos: 4500,
      controlarEstoque: true,
    });

    const mov = await estoqueRepo.registrarMovimentacao({
      produtoId: produto.id,
      tipoMovimento: 'SAIDA_VENDA',
      quantidade: 1.25,
    });

    expect(mov.saldoAnterior).toBe(5.5);
    expect(mov.saldoPosterior).toBe(4.25);

    const atualizado = await produtoRepo.buscarPorId(produto.id);
    expect(atualizado?.estoqueAtual).toBe(4.25);
  });

  it('deve rejeitar movimentacao com quantidade menor ou igual a zero', async () => {
    const produto = await produtoRepo.criar({
      nome: 'Item Teste',
      estoqueAtual: 10,
      precoVendaCentavos: 100,
    });

    expect(
      estoqueRepo.registrarMovimentacao({
        produtoId: produto.id,
        tipoMovimento: 'ENTRADA_COMPRA',
        quantidade: 0,
      }),
    ).rejects.toThrow('A quantidade da movimentação deve ser estritamente positiva.');
  });

  it('deve listar historico cronologico do Kardex', async () => {
    const p = await produtoRepo.criar({
      nome: 'Café Torrado 500g',
      estoqueAtual: 0,
      precoVendaCentavos: 1800,
    });

    await estoqueRepo.registrarMovimentacao({
      produtoId: p.id,
      tipoMovimento: 'ENTRADA_COMPRA',
      quantidade: 10,
    });

    await estoqueRepo.registrarMovimentacao({
      produtoId: p.id,
      tipoMovimento: 'SAIDA_VENDA',
      quantidade: 3,
    });

    const historico = await estoqueRepo.listarKardex(p.id);
    expect(historico.length).toBe(2);
    // Mais recente primeiro
    expect(historico[0].tipoMovimento).toBe('SAIDA_VENDA');
    expect(historico[1].tipoMovimento).toBe('ENTRADA_COMPRA');
  });
});
