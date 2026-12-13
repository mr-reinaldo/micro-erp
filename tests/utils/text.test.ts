import { describe, it, expect } from 'bun:test';
import { normalizarTextoBusca } from '@/utils/text';

describe('Utils: Text', () => {
  describe('normalizarTextoBusca', () => {
    it('deve remover acentos, cedilha e normalizar para minusculas', () => {
      expect(normalizarTextoBusca('Café Açúcar João')).toBe('cafe acucar joao');
      expect(normalizarTextoBusca('Cartão de Crédito')).toBe('cartao de credito');
      expect(normalizarTextoBusca('Óleo 100%')).toBe('oleo 100%');
    });
  });
});
