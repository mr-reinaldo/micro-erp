import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { ServicoRepository } from '@/repositories/servico.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';

describe('Repository: ServicoRepository', () => {
  let repo: ServicoRepository;
  let catRepo: CategoriaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new ServicoRepository(db);
    catRepo = new CategoriaRepository(db);
  });

  it('deve criar e listar serviços com nome da categoria vinculada', async () => {
    const cat = await catRepo.criar({ nome: 'Mão de Obra', tipo: 'SERVICO' });

    const s1 = await repo.criar({
      nome: 'Troca de Óleo e Filtro',
      descricao: 'Serviço rápido de mecânica',
      valorPadraoCentavos: 5000,
      custoEstimadoCentavos: 1500,
      garantiaDias: 30,
      categoriaId: cat.id,
    });

    expect(s1.id).toBeDefined();
    expect(s1.valorPadraoCentavos).toBe(5000);

    const lista = await repo.listar();
    expect(lista.length).toBe(1);
    expect(lista[0].nome).toBe('Troca de Óleo e Filtro');
    expect(lista[0].categoriaNome).toBe('Mão de Obra');
  });

  it('deve filtrar serviços por query de busca', async () => {
    await repo.criar({ nome: 'Formatação de Computador', valorPadraoCentavos: 12000 });
    await repo.criar({ nome: 'Instalação de SSD', valorPadraoCentavos: 8000 });

    const busca = await repo.listar({ query: 'SSD' });
    expect(busca.length).toBe(1);
    expect(busca[0].nome).toBe('Instalação de SSD');
  });

  it('deve atualizar dados do serviço', async () => {
    const s = await repo.criar({ nome: 'Limpeza de Bico', valorPadraoCentavos: 7000 });
    const atualizado = await repo.atualizar(s.id, {
      valorPadraoCentavos: 8500,
      descricao: 'Limpeza ultrassônica',
    });

    expect(atualizado.valorPadraoCentavos).toBe(8500);
    expect(atualizado.descricao).toBe('Limpeza ultrassônica');
  });

  it('deve realizar soft delete do serviço', async () => {
    const s = await repo.criar({ nome: 'Serviço Descontinuado', valorPadraoCentavos: 3000 });
    await repo.softDelete(s.id);

    const lista = await repo.listar();
    expect(lista.length).toBe(0);

    const buscado = await repo.buscarPorId(s.id);
    expect(buscado).toBeNull();
  });
});
