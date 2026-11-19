import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { ContaPagarRepository } from '@/repositories/conta-pagar.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';

describe('Repository: ContaPagarRepository (Despesas)', () => {
  let repo: ContaPagarRepository;
  let caixaRepo: CaixaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new ContaPagarRepository(db);
    caixaRepo = new CaixaRepository(db);
  });

  it('deve criar e listar contas a pagar', async () => {
    const conta = await repo.criar({
      descricao: 'Internet Fibra',
      valorCentavos: 12000,
      dataVencimento: '2026-12-05',
    });

    expect(conta.id).toBeDefined();
    expect(conta.descricao).toBe('Internet Fibra');
    expect(conta.status).toBe('ABERTO');

    const lista = await repo.listar({ status: 'ABERTO' });
    expect(lista.length).toBe(1);
    expect(lista[0].valorCentavos).toBe(12000);
  });

  it('deve quitar despesa e lancar saida no livro-caixa', async () => {
    const conta = await repo.criar({
      descricao: 'Aluguel do Ponto',
      valorCentavos: 150000, // R$ 1.500,00
      dataVencimento: '2026-12-10',
    });

    const quitada = await repo.pagarConta({
      contaId: conta.id,
      valorPagoCentavos: 150000,
      meioPagamentoId: 2, // Pix
      dataPagamento: '2026-11-20',
      observacoes: 'Comprovante #9988',
    });

    expect(quitada.status).toBe('PAGO');
    expect(quitada.dataPagamento).toBe('2026-11-20');

    // Verifica que gerou SAIDA no livro-caixa
    const lancamentos = await caixaRepo.listar({ origem: 'PAGAMENTO_CONTA' });
    expect(lancamentos.length).toBe(1);
    expect(lancamentos[0].tipo).toBe('SAIDA');
    expect(lancamentos[0].valorLiquidoCentavos).toBe(150000);
    expect(lancamentos[0].descricao).toContain('Aluguel do Ponto');
  });
});
