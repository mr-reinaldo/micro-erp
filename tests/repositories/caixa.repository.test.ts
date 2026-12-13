import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDatabase } from '../test-helper';
import { CaixaRepository } from '@/repositories/caixa.repository';

describe('Repository: CaixaRepository (Livro-Caixa)', () => {
  let caixaRepo: CaixaRepository;

  beforeEach(() => {
    const { db } = createTestDatabase();
    caixaRepo = new CaixaRepository(db);
  });

  it('deve registrar entrada no livro-caixa com calculo de valor liquido', async () => {
    // Venda de R$ 100,00 com taxa da maquininha de R$ 3,49 (349 centavos)
    const lancamento = await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda Cartão de Crédito',
      meioPagamentoId: 4, // Cartão de crédito
      valorBrutoCentavos: 10000,
      taxaCentavos: 349,
      valorLiquidoCentavos: 9651,
      dataLancamento: '2026-11-19T10:00:00.000Z',
    });

    expect(lancamento.id).toBeDefined();
    expect(lancamento.valorBrutoCentavos).toBe(10000);
    expect(lancamento.taxaCentavos).toBe(349);
    expect(lancamento.valorLiquidoCentavos).toBe(9651);
  });

  it('deve registrar saida de caixa (despesa)', async () => {
    const lancamento = await caixaRepo.registrar({
      tipo: 'SAIDA',
      origem: 'DESPESA_AVULSA',
      descricao: 'Material de Limpeza',
      meioPagamentoId: 1, // Dinheiro
      valorBrutoCentavos: 4500, // R$ 45,00
      taxaCentavos: 0,
      valorLiquidoCentavos: 4500,
      dataLancamento: '2026-11-19T11:00:00.000Z',
    });

    expect(lancamento.id).toBeDefined();
    expect(lancamento.tipo).toBe('SAIDA');
    expect(lancamento.valorLiquidoCentavos).toBe(4500);
  });

  it('deve filtrar lancamentos por tipo e origem', async () => {
    await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda 1',
      meioPagamentoId: 1,
      valorBrutoCentavos: 5000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 5000,
    });

    await caixaRepo.registrar({
      tipo: 'SAIDA',
      origem: 'PAGAMENTO_CONTA',
      descricao: 'Conta de Luz',
      meioPagamentoId: 2,
      valorBrutoCentavos: 12000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 12000,
    });

    const apenasEntradas = await caixaRepo.listar({ tipo: 'ENTRADA' });
    expect(apenasEntradas.length).toBe(1);
    expect(apenasEntradas[0].origem).toBe('VENDA_AVISTA');

    const apenasSaidas = await caixaRepo.listar({ tipo: 'SAIDA' });
    expect(apenasSaidas.length).toBe(1);
    expect(apenasSaidas[0].origem).toBe('PAGAMENTO_CONTA');
  });

  it('deve consolidar o resumo financeiro com entradas, saidas e saldo liquido', async () => {
    // Entrada 1: R$ 200,00 bruto, R$ 6,00 taxa, R$ 194,00 líquido
    await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda Cartão',
      meioPagamentoId: 3,
      valorBrutoCentavos: 20000,
      taxaCentavos: 600,
      valorLiquidoCentavos: 19400,
      dataLancamento: '2026-11-19T10:00:00.000Z',
    });

    // Entrada 2: R$ 100,00 líquido (Pix sem taxa)
    await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda Pix',
      meioPagamentoId: 2,
      valorBrutoCentavos: 10000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 10000,
      dataLancamento: '2026-11-19T11:00:00.000Z',
    });

    // Saída: R$ 80,00 (8000 centavos)
    await caixaRepo.registrar({
      tipo: 'SAIDA',
      origem: 'DESPESA_AVULSA',
      descricao: 'Café e Açúcar',
      meioPagamentoId: 1,
      valorBrutoCentavos: 8000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 8000,
      dataLancamento: '2026-11-19T12:00:00.000Z',
    });

    const resumo = await caixaRepo.obterResumoPeriodo();

    // Total Entradas Líquidas = 19400 + 10000 = 29400
    expect(resumo.totalEntradasCentavos).toBe(29400);
    // Total Saídas = 8000
    expect(resumo.totalSaidasCentavos).toBe(8000);
    // Total Taxas = 600
    expect(resumo.totalTaxasCentavos).toBe(600);
    // Saldo Líquido = 29400 - 8000 = 21400 centavos (R$ 214,00)
    expect(resumo.saldoLiquidoCentavos).toBe(21400);
  });

  it('deve remover/estornar lancamento avulso do caixa', async () => {
    const lancamento = await caixaRepo.registrar({
      tipo: 'SAIDA',
      origem: 'SANGRIA',
      descricao: 'Sangria de Caixa Teste',
      meioPagamentoId: 1,
      valorBrutoCentavos: 5000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 5000,
    });

    let lista = await caixaRepo.listar();
    expect(lista.length).toBe(1);

    const removido = await caixaRepo.removerLancamento(lancamento.id);
    expect(removido).toBe(true);

    lista = await caixaRepo.listar();
    expect(lista.length).toBe(0);
  });

  it('deve agrupar corretamente o fechamento por meio de pagamento', async () => {
    // Dinheiro: 1 entrada (5000), 1 saída (2000) -> saldo 3000
    await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda em Dinheiro',
      meioPagamentoId: 1, // Dinheiro
      valorBrutoCentavos: 5000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 5000,
    });
    await caixaRepo.registrar({
      tipo: 'SAIDA',
      origem: 'SANGRIA',
      descricao: 'Sangria de Gaveta',
      meioPagamentoId: 1,
      valorBrutoCentavos: 2000,
      taxaCentavos: 0,
      valorLiquidoCentavos: 2000,
    });

    // Pix: 1 entrada (8500) -> saldo 8500
    await caixaRepo.registrar({
      tipo: 'ENTRADA',
      origem: 'VENDA_AVISTA',
      descricao: 'Venda Pix',
      meioPagamentoId: 2, // Pix
      valorBrutoCentavos: 8500,
      taxaCentavos: 0,
      valorLiquidoCentavos: 8500,
    });

    const fechamento = await caixaRepo.obterFechamentoPorMeioPagamento();
    expect(fechamento.length).toBeGreaterThanOrEqual(2);

    const dinheiro = fechamento.find((f) => f.meioPagamentoId === 1);
    expect(dinheiro).toBeDefined();
    expect(dinheiro?.totalEntradasCentavos).toBe(5000);
    expect(dinheiro?.totalSaidasCentavos).toBe(2000);
    expect(dinheiro?.saldoLiquidoCentavos).toBe(3000);
    expect(dinheiro?.totalLancamentos).toBe(2);

    const pix = fechamento.find((f) => f.meioPagamentoId === 2);
    expect(pix).toBeDefined();
    expect(pix?.totalEntradasCentavos).toBe(8500);
    expect(pix?.totalSaidasCentavos).toBe(0);
    expect(pix?.saldoLiquidoCentavos).toBe(8500);
  });
});
