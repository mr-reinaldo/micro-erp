import { describe, it, expect, beforeEach } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createTestDatabase } from '../test-helper';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { clientes, contasReceber } from '@/database/schema';

describe('Repository: ClienteRepository', () => {
  let repo: ClienteRepository;
  let dbRef: any;

  beforeEach(() => {
    const { db } = createTestDatabase();
    dbRef = db;
    repo = new ClienteRepository(db);
  });

  it('deve criar cliente com higienizacao de CPF e telefone', async () => {
    const cliente = await repo.criar({
      nome: 'José da Silva',
      apelido: 'Zezinho',
      documento: '529.982.247-25',
      telefone: '(11) 98765-4321',
      limiteFiadoCentavos: 50000,
    });

    expect(cliente.id).toBeDefined();
    expect(cliente.documento).toBe('52998224725');
    expect(cliente.telefone).toBe('11987654321');
    expect(cliente.limiteFiadoCentavos).toBe(50000);
  });

  it('deve listar e filtrar clientes por termo de busca', async () => {
    await repo.criar({ nome: 'Maria Santos', telefone: '11999998888' });
    await repo.criar({ nome: 'Carlos Oliveira', documento: '04431940989' });

    const buscaMaria = await repo.listar({ query: 'Santos' });
    expect(buscaMaria.length).toBe(1);
    expect(buscaMaria[0].nome).toBe('Maria Santos');

    const buscaDoc = await repo.listar({ query: '04431940989' });
    expect(buscaDoc.length).toBe(1);
    expect(buscaDoc[0].nome).toBe('Carlos Oliveira');
  });

  it('deve buscar cliente por documento higienizado', async () => {
    await repo.criar({ nome: 'Ana Costa', documento: '529.982.247-25' });

    const buscado = await repo.buscarPorDocumento('52998224725');
    expect(buscado).not.toBeNull();
    expect(buscado?.nome).toBe('Ana Costa');
  });

  it('deve atualizar dados do cliente', async () => {
    const criado = await repo.criar({ nome: 'João Teste', limiteFiadoCentavos: 10000 });
    const atualizado = await repo.atualizar(criado.id, {
      limiteFiadoCentavos: 25000,
      apelido: 'Jão',
    });

    expect(atualizado?.limiteFiadoCentavos).toBe(25000);
    expect(atualizado?.apelido).toBe('Jão');
  });

  it('deve realizar soft delete do cliente', async () => {
    const criado = await repo.criar({ nome: 'Cliente Para Excluir' });
    const deletado = await repo.softDelete(criado.id);
    expect(deletado).toBe(true);

    const lista = await repo.listar();
    expect(lista.find((c) => c.id === criado.id)).toBeUndefined();
  });

  it('deve anonimizar cliente para conformidade com a LGPD', async () => {
    const cliente = await repo.criar({
      nome: 'Titular de Dados Pessoais',
      documento: '52998224725',
      telefone: '11988887777',
      endereco: 'Rua Principal, 123',
    });

    const anonimizado = await repo.anonimizarLGPD(cliente.id);
    expect(anonimizado).toBe(true);

    // Consulta direta sem filtro de soft delete para verificar anonimizacao
    const [registro] = await dbRef
      .select()
      .from(clientes)
      .where(eq(clientes.id, cliente.id));

    expect(registro.nome).toContain('CLIENTE ANONIMIZADO');
    expect(registro.documento).toBeNull();
    expect(registro.telefone).toBeNull();
    expect(registro.endereco).toBeNull();
    expect(registro.deletedAt).not.toBeNull();

    // Busca pelo repositorio retorna nulo pois esta com soft delete
    const busca = await repo.buscarPorId(cliente.id);
    expect(busca).toBeNull();
  });

  it('deve registrar consentimento LGPD com timestamp', async () => {
    const cliente = await repo.criar({ nome: 'Cliente Consentimento' });
    expect(cliente.consentimentoLgpdEm).toBeNull();

    await repo.registrarConsentimentoLGPD(cliente.id);
    const atualizado = await repo.buscarPorId(cliente.id);
    expect(atualizado?.consentimentoLgpdEm).not.toBeNull();
  });

  it('deve calcular saldo devedor somando parcelas em aberto', async () => {
    const cliente = await repo.criar({ nome: 'Cliente com Fiado' });

    // Insere parcelas de fiado
    await dbRef.insert(contasReceber).values([
      {
        clienteId: cliente.id,
        descricao: 'Parcela 1',
        valorOriginalCentavos: 10000,
        valorPagoCentavos: 2000, // Resta 8000
        status: 'PARCIAL',
        dataVencimento: '2026-12-01',
      },
      {
        clienteId: cliente.id,
        descricao: 'Parcela 2',
        valorOriginalCentavos: 5000,
        valorPagoCentavos: 0, // Resta 5000
        status: 'ABERTO',
        dataVencimento: '2027-01-01',
      },
      {
        clienteId: cliente.id,
        descricao: 'Parcela 3 (Paga)',
        valorOriginalCentavos: 3000,
        valorPagoCentavos: 3000,
        status: 'PAGO',
        dataVencimento: '2026-11-01',
      },
    ]);

    const saldo = await repo.obterSaldoDevedor(cliente.id);
    // Esperado: 8000 + 5000 = 13000 centavos
    expect(saldo).toBe(13000);
  });
});
