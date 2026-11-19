import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { CategoriaRepository } from '@/repositories/categoria.repository';

describe('Repository: CategoriaRepository', () => {
  let repo: CategoriaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new CategoriaRepository(db);
  });

  it('deve criar e listar categorias por tipo', async () => {
    const c1 = await repo.criar({ nome: 'Bebidas', tipo: 'PRODUTO' });
    const c2 = await repo.criar({ nome: 'Aluguel', tipo: 'DESPESA' });

    expect(c1.id).toBeDefined();
    expect(c2.id).toBeDefined();

    const produtos = await repo.listar('PRODUTO');
    expect(produtos.length).toBe(1);
    expect(produtos[0].nome).toBe('Bebidas');

    const despesas = await repo.listar('DESPESA');
    expect(despesas.length).toBe(1);
    expect(despesas[0].nome).toBe('Aluguel');

    const todas = await repo.listar();
    expect(todas.length).toBe(2);
  });

  it('deve buscar categoria por id', async () => {
    const criada = await repo.criar({ nome: 'Serviços Elétricos', tipo: 'SERVICO' });
    const buscada = await repo.buscarPorId(criada.id);

    expect(buscada).not.toBeNull();
    expect(buscada?.nome).toBe('Serviços Elétricos');
  });

  it('deve atualizar categoria', async () => {
    const criada = await repo.criar({ nome: 'Alimentacao', tipo: 'PRODUTO' });
    const atualizada = await repo.atualizar(criada.id, { nome: 'Alimentação Geral', corHex: '#10B981' });

    expect(atualizada?.nome).toBe('Alimentação Geral');
    expect(atualizada?.corHex).toBe('#10B981');
  });

  it('deve realizar soft delete e nao retornar em listar()', async () => {
    const criada = await repo.criar({ nome: 'Temporária', tipo: 'RECEITA' });
    const deleted = await repo.softDelete(criada.id);
    expect(deleted).toBe(true);

    const lista = await repo.listar();
    expect(lista.find((c) => c.id === criada.id)).toBeUndefined();

    const buscada = await repo.buscarPorId(criada.id);
    expect(buscada).toBeNull();
  });
});
