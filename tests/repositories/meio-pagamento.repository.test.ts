import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';

describe('Repository: MeioPagamentoRepository', () => {
  let repo: MeioPagamentoRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new MeioPagamentoRepository(db);
  });

  it('deve listar meios de pagamento iniciais ativos', async () => {
    const lista = await repo.listar(true);
    expect(lista.length).toBeGreaterThanOrEqual(5);

    const nomes = lista.map((m) => m.nome);
    expect(nomes).toContain('Dinheiro');
    expect(nomes).toContain('Pix');
  });

  it('deve criar novo meio de pagamento com taxas em basis points', async () => {
    const novo = await repo.criar({
      nome: 'Voucher Alimentação',
      tipo: 'OUTRO',
      taxaPercentualBps: 250, // 2,50%
      taxaFixaCentavos: 30, // R$ 0,30
      prazoRecebimentoDias: 15,
      permiteParcelamento: false,
      ativo: true,
    });

    expect(novo.id).toBeDefined();
    expect(novo.taxaPercentualBps).toBe(250);
    expect(novo.taxaFixaCentavos).toBe(30);

    const buscado = await repo.buscarPorId(novo.id);
    expect(buscado?.nome).toBe('Voucher Alimentação');
  });

  it('deve atualizar meio de pagamento e desativar', async () => {
    const novo = await repo.criar({
      nome: 'Cheque',
      tipo: 'OUTRO',
      ativo: true,
    });

    const atualizado = await repo.atualizar(novo.id, { ativo: false });
    expect(atualizado?.ativo).toBe(false);

    const apenasAtivos = await repo.listar(true);
    expect(apenasAtivos.find((m) => m.id === novo.id)).toBeUndefined();
  });
});
