import { describe, it, expect } from 'bun:test';
import {
  formatCentavosToBRL,
  parseBRLToCentavos,
  calcularTaxaBps,
  calcularValorLiquido,
  percentualToBps,
  formatBpsToPercentual,
  calcularMargemLucroBps,
} from '@/utils/currency';

describe('Utils: Currency & Centavos', () => {
  describe('formatCentavosToBRL', () => {
    it('deve formatar valor positivo em centavos para Real', () => {
      const res = formatCentavosToBRL(15000);
      expect(res.replace(/\u00a0/g, ' ')).toBe('R$ 150,00');
    });

    it('deve formatar zero corretamente', () => {
      const res = formatCentavosToBRL(0);
      expect(res.replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    });

    it('deve lidar com null ou undefined retornando R$ 0,00', () => {
      expect(formatCentavosToBRL(null).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
      expect(formatCentavosToBRL(undefined).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    });

    it('deve formatar valores fracionários pequenos', () => {
      const res = formatCentavosToBRL(99);
      expect(res.replace(/\u00a0/g, ' ')).toBe('R$ 0,99');
    });
  });

  describe('parseBRLToCentavos', () => {
    it('deve converter string com virgula para centavos', () => {
      expect(parseBRLToCentavos('150,50')).toBe(15050);
      expect(parseBRLToCentavos('10,00')).toBe(1000);
      expect(parseBRLToCentavos('0,99')).toBe(99);
    });

    it('deve converter string formatada com R$ e pontos de milhar', () => {
      expect(parseBRLToCentavos('R$ 1.500,00')).toBe(150000);
    });

    it('deve aceitar ponto decimal simples como entrada monetaria', () => {
      expect(parseBRLToCentavos('150.50')).toBe(15050);
      expect(parseBRLToCentavos('R$ 1.500,00')).toBe(150000);
    });

    it('deve converter valor numerico diretamente', () => {
      expect(parseBRLToCentavos(150.5)).toBe(15050);
      expect(parseBRLToCentavos(10)).toBe(1000);
    });

    it('deve retornar 0 para entradas invalidas ou vazias', () => {
      expect(parseBRLToCentavos(null)).toBe(0);
      expect(parseBRLToCentavos('')).toBe(0);
      expect(parseBRLToCentavos('abc')).toBe(0);
    });
  });

  describe('calcularTaxaBps', () => {
    it('deve calcular taxa em basis points (100 bps = 1,00%)', () => {
      // 100,00 (10000 centavos) com 3,49% (349 bps) = 3,49 (349 centavos)
      expect(calcularTaxaBps(10000, 349)).toBe(349);
      // 50,00 (5000 centavos) com 2,00% (200 bps) = 1,00 (100 centavos)
      expect(calcularTaxaBps(5000, 200)).toBe(100);
    });

    it('deve retornar 0 quando o valor ou a taxa forem zero ou negativos', () => {
      expect(calcularTaxaBps(0, 349)).toBe(0);
      expect(calcularTaxaBps(10000, 0)).toBe(0);
      expect(calcularTaxaBps(-100, 349)).toBe(0);
    });

    it('deve arredondar corretamente para o centavo mais proximo', () => {
      // 10,55 (1055 centavos) * 3,49% = 36.8195 centavos -> arredonda para 37 centavos
      expect(calcularTaxaBps(1055, 349)).toBe(37);
    });
  });

  describe('calcularValorLiquido', () => {
    it('deve descontar taxa percentual e taxa fixa', () => {
      // R$ 100,00 (10000 centavos), taxa 2% (200 bps = 200 centavos), fixa R$ 0,50 (50 centavos)
      // Líquido esperado = 10000 - 200 - 50 = 9750
      expect(calcularValorLiquido(10000, 200, 50)).toBe(9750);
    });

    it('deve respeitar limite minimo de 0 se as taxas superarem o valor', () => {
      expect(calcularValorLiquido(100, 0, 500)).toBe(0);
    });
  });

  describe('percentualToBps & formatBpsToPercentual', () => {
    it('deve converter percentual para basis points', () => {
      expect(percentualToBps(3.49)).toBe(349);
      expect(percentualToBps('3,49')).toBe(349);
      expect(percentualToBps(1.5)).toBe(150);
      expect(percentualToBps(0)).toBe(0);
    });

    it('deve formatar basis points para percentual legivel', () => {
      expect(formatBpsToPercentual(349)).toBe('3,49%');
      expect(formatBpsToPercentual(100)).toBe('1,00%');
      expect(formatBpsToPercentual(0)).toBe('0,00%');
      expect(formatBpsToPercentual(null)).toBe('0,00%');
    });
  });

  describe('calcularMargemLucroBps', () => {
    it('deve calcular markup sobre o custo em bps', () => {
      // Custo R$ 50,00 (5000), Venda R$ 100,00 (10000) -> Lucro 100% = 10000 bps
      expect(calcularMargemLucroBps(5000, 10000)).toBe(10000);
      // Custo R$ 80,00 (8000), Venda R$ 100,00 (10000) -> Lucro 25% = 2500 bps
      expect(calcularMargemLucroBps(8000, 10000)).toBe(2500);
    });

    it('deve retornar 0 se nao houver lucro ou se o custo for zero', () => {
      expect(calcularMargemLucroBps(0, 1000)).toBe(0);
      expect(calcularMargemLucroBps(1000, 800)).toBe(0);
    });
  });
});
