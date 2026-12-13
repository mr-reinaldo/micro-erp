import { describe, it, expect } from 'bun:test';
import { gerarCsvVendas, gerarCsvLivroCaixa, gerarCsvEstoque } from '@/utils/csv';

describe('Utils: CSV Export', () => {
  it('deve gerar CSV de Vendas formatado com UTF-8 BOM e delimitador ponto-e-vírgula', () => {
    const csv = gerarCsvVendas([
      {
        codigoRegistro: 'REG-000001',
        createdAt: '2026-11-20T10:00:00.000Z',
        clienteNome: 'Maria Joana',
        meioPagamentoNome: 'PIX',
        valorTotalCentavos: 15000,
        taxaMaquininhaCentavos: 0,
        valorLiquidoCentavos: 15000,
        status: 'CONCLUIDO',
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Código;Data/Hora;Cliente;Forma de Pagamento;Valor Bruto (R$);Taxa (R$);Valor Líquido (R$);Status');
    expect(csv).toContain('REG-000001;2026-11-20T10:00:00.000Z;Maria Joana;PIX;150,00;0,00;150,00;CONCLUIDO');
  });

  it('deve gerar CSV de Livro-Caixa com escape correto de strings com ponto-e-vírgula', () => {
    const csv = gerarCsvLivroCaixa([
      {
        id: 1,
        dataLancamento: '2026-11-20T12:00:00.000Z',
        tipo: 'ENTRADA',
        origem: 'VENDA_AVISTA',
        descricao: 'Venda de Café; Açúcar e Pão',
        valorBrutoCentavos: 2550,
        taxaCentavos: 50,
        valorLiquidoCentavos: 2500,
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Venda de Café; Açúcar e Pão"');
    expect(csv).toContain('25,50;0,50;25,00');
  });

  it('deve gerar CSV de Estoque com decimais e unidades de medida', () => {
    const csv = gerarCsvEstoque([
      {
        nome: 'Queijo Muçarela',
        codigoBarras: '7891234567890',
        categoriaNome: 'Frios',
        estoqueAtual: 2.5,
        unidadeMedida: 'KG',
        precoCustoCentavos: 3500,
        precoVendaCentavos: 5990,
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Queijo Muçarela;7891234567890;Frios;2,5;KG;35,00;59,90');
  });

  it('deve neutralizar payloads de CSV Formula / DDE Injection em campos de texto', () => {
    const csv = gerarCsvVendas([
      {
        codigoRegistro: '=CMD|\' /C calc\'!A0',
        createdAt: '2026-12-13T10:00:00.000Z',
        clienteNome: '+1+1',
        meioPagamentoNome: '@SUM(A1:A2)',
        valorTotalCentavos: 5000,
        taxaMaquininhaCentavos: 0,
        valorLiquidoCentavos: 5000,
        status: '-2+3',
      },
    ]);

    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+1+1");
    expect(csv).toContain("'@SUM(A1:A2)");
    expect(csv).toContain("'-2+3");
  });
});
