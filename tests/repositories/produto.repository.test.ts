import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { ProdutoRepository } from '@/repositories/produto.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';

describe('Repository: ProdutoRepository', () => {
  let repo: ProdutoRepository;
  let catRepo: CategoriaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new ProdutoRepository(db);
    catRepo = new CategoriaRepository(db);
  });

  it('deve criar produto com calculo de margem em bps', async () => {
    const produto = await repo.criar({
      nome: 'Refrigerante Cola 2L',
      codigoBarras: '7891234567890',
      precoCustoCentavos: 500, // R$ 5,00
      precoVendaCentavos: 1000, // R$ 10,00 -> 100% de margem
      estoqueAtual: 50,
      estoqueMinimo: 10,
    });

    expect(produto.id).toBeDefined();
    expect(produto.nome).toBe('Refrigerante Cola 2L');

    const buscado = await repo.buscarPorId(produto.id);
    expect(buscado?.margemLucroBps).toBe(10000); // 100,00%
  });

  it('deve listar produtos com nome da categoria', async () => {
    const cat = await catRepo.criar({ nome: 'Bebidas', tipo: 'PRODUTO' });

    await repo.criar({
      nome: 'Suco de Laranja 1L',
      categoriaId: cat.id,
      precoVendaCentavos: 800,
    });

    const lista = await repo.listar();
    expect(lista.length).toBe(1);
    expect(lista[0].nome).toBe('Suco de Laranja 1L');
    expect(lista[0].categoriaNome).toBe('Bebidas');
  });

  it('deve buscar produto por codigo de barras ou codigo interno', async () => {
    const produto = await repo.criar({
      nome: 'Água Mineral 500ml',
      codigoInterno: 'PRD-000099',
      codigoBarras: '7899998887771',
      precoVendaCentavos: 300,
    });

    const porBarras = await repo.buscarPorCodigoOuBarras('7899998887771');
    expect(porBarras?.id).toBe(produto.id);

    const porInterno = await repo.buscarPorCodigoOuBarras('PRD-000099');
    expect(porInterno?.id).toBe(produto.id);

    const inexistente = await repo.buscarPorCodigoOuBarras('0000000000');
    expect(inexistente).toBeNull();
  });

  it('deve atualizar produto e realizar soft delete', async () => {
    const p = await repo.criar({
      nome: 'Biscoito Recheado',
      precoVendaCentavos: 400,
    });

    const atualizado = await repo.atualizar(p.id, { precoVendaCentavos: 450 });
    expect(atualizado?.precoVendaCentavos).toBe(450);

    const deletado = await repo.softDelete(p.id);
    expect(deletado).toBe(true);

    const lista = await repo.listar();
    expect(lista.find((item) => item.id === p.id)).toBeUndefined();
  });

  it('deve identificar produtos com estoque critico (abaixo ou igual ao minimo)', async () => {
    // Produto com estoque normal (50 > 10)
    await repo.criar({
      nome: 'Arroz 5kg',
      estoqueAtual: 50,
      estoqueMinimo: 10,
      controlarEstoque: true,
      precoVendaCentavos: 2500,
    });

    // Produto com estoque critico (2 <= 5)
    const critico1 = await repo.criar({
      nome: 'Feijão 1kg',
      estoqueAtual: 2,
      estoqueMinimo: 5,
      controlarEstoque: true,
      precoVendaCentavos: 800,
    });

    // Produto sem controle de estoque
    await repo.criar({
      nome: 'Serviço de Frete',
      estoqueAtual: 0,
      estoqueMinimo: 0,
      controlarEstoque: false,
      precoVendaCentavos: 1500,
    });

    const criticos = await repo.listarEstoqueCritico();
    expect(criticos.length).toBe(1);
    expect(criticos[0].id).toBe(critico1.id);
    expect(criticos[0].nome).toBe('Feijão 1kg');
  });
});
