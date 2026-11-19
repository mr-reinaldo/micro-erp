import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { ContaReceberRepository } from '@/repositories/conta-receber.repository';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CaixaRepository } from '@/repositories/caixa.repository';

describe('Repository: ContaReceberRepository (Fiado)', () => {
  let repo: ContaReceberRepository;
  let clienteRepo: ClienteRepository;
  let caixaRepo: CaixaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    repo = new ContaReceberRepository(db);
    clienteRepo = new ClienteRepository(db);
    caixaRepo = new CaixaRepository(db);
  });

  it('deve criar e listar contas a receber', async () => {
    const cliente = await clienteRepo.criar({ nome: 'Marcos Vinicius' });

    const conta = await repo.criar({
      clienteId: cliente.id,
      descricao: 'Fiado Compra Mercearia',
      valorOriginalCentavos: 10000,
      dataVencimento: '2026-12-10',
    });

    expect(conta.id).toBeDefined();
    expect(conta.valorOriginalCentavos).toBe(10000);
    expect(conta.valorPagoCentavos).toBe(0);
    expect(conta.status).toBe('ABERTO');

    const lista = await repo.listar({ clienteId: cliente.id });
    expect(lista.length).toBe(1);
    expect(lista[0].descricao).toBe('Fiado Compra Mercearia');
  });

  it('deve realizar baixa parcial de uma parcela e lancar entrada no livro-caixa', async () => {
    const cliente = await clienteRepo.criar({ nome: 'Luciana Souza' });

    const conta = await repo.criar({
      clienteId: cliente.id,
      descricao: 'Fiado Roupas',
      valorOriginalCentavos: 20000, // R$ 200,00
      numeroParcela: 1,
      totalParcelas: 1,
      dataVencimento: '2026-12-15',
    });

    // Paga R$ 50,00 (5000 centavos) em Dinheiro (meio 1)
    const atualizada = await repo.baixarParcela({
      contaId: conta.id,
      valorPagoCentavos: 5000,
      meioPagamentoId: 1,
      dataPagamento: '2026-11-20',
    });

    expect(atualizada.valorPagoCentavos).toBe(5000);
    expect(atualizada.status).toBe('PARCIAL');

    // Verifica que gerou lançamento correspondente no livro-caixa
    const lancamentos = await caixaRepo.listar({ origem: 'RECEBIMENTO_FIADO' });
    expect(lancamentos.length).toBe(1);
    expect(lancamentos[0].valorLiquidoCentavos).toBe(5000);
    expect(lancamentos[0].tipo).toBe('ENTRADA');
  });

  it('deve quitar totalmente a parcela e alterar status para PAGO', async () => {
    const cliente = await clienteRepo.criar({ nome: 'Roberto Dias' });

    const conta = await repo.criar({
      clienteId: cliente.id,
      descricao: 'Fiado R$ 80,00',
      valorOriginalCentavos: 8000,
      dataVencimento: '2026-12-05',
    });

    // Paga total R$ 80,00 via Pix (meio 2)
    const quitada = await repo.baixarParcela({
      contaId: conta.id,
      valorPagoCentavos: 8000,
      meioPagamentoId: 2,
    });

    expect(quitada.valorPagoCentavos).toBe(8000);
    expect(quitada.status).toBe('PAGO');

    // Tentar pagar novamente deve lançar erro
    expect(
      repo.baixarParcela({
        contaId: conta.id,
        valorPagoCentavos: 1000,
        meioPagamentoId: 1,
      }),
    ).rejects.toThrow("Esta conta já se encontra com status 'PAGO'");
  });
});
