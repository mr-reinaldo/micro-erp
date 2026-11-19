import { describe, it, expect } from 'bun:test';
import {
  cleanDocument,
  isValidCPF,
  isValidCNPJ,
  isValidDocument,
  getDocumentType,
  formatCPF,
  formatCNPJ,
  formatDocument,
} from '@/utils/document';

describe('Utils: Document (CPF e CNPJ)', () => {
  describe('cleanDocument', () => {
    it('deve remover caracteres especiais de pontuacao e espacos', () => {
      expect(cleanDocument('123.456.789-01')).toBe('12345678901');
      expect(cleanDocument('12.345.678/0001-90')).toBe('12345678000190');
      expect(cleanDocument('   123 456   ')).toBe('123456');
      expect(cleanDocument(null)).toBe('');
    });
  });

  describe('isValidCPF', () => {
    it('deve validar CPFs com digitos verificadores corretos', () => {
      // CPFs com dígitos matematicamente válidos
      expect(isValidCPF('52998224725')).toBe(true);
      expect(isValidCPF('529.982.247-25')).toBe(true);
      expect(isValidCPF('11144477735')).toBe(true);
    });

    it('deve rejeitar CPFs com digitos verificadores incorretos', () => {
      expect(isValidCPF('52998224726')).toBe(false);
      expect(isValidCPF('12345678900')).toBe(false);
    });

    it('deve rejeitar CPFs repetidos conhecidos (ex: 111.111.111-11)', () => {
      expect(isValidCPF('00000000000')).toBe(false);
      expect(isValidCPF('11111111111')).toBe(false);
      expect(isValidCPF('99999999999')).toBe(false);
    });

    it('deve rejeitar comprimentos incorretos ou valores nulos', () => {
      expect(isValidCPF('123')).toBe(false);
      expect(isValidCPF('123456789012')).toBe(false);
      expect(isValidCPF(null)).toBe(false);
    });
  });

  describe('isValidCNPJ', () => {
    it('deve validar CNPJs com digitos verificadores corretos', () => {
      expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
      expect(isValidCNPJ('11222333000181')).toBe(true);
      expect(isValidCNPJ('04.252.011/0001-10')).toBe(true);
    });

    it('deve rejeitar CNPJs com digitos verificadores incorretos', () => {
      expect(isValidCNPJ('11222333000182')).toBe(false);
    });

    it('deve rejeitar CNPJs repetidos (ex: 00000000000000)', () => {
      expect(isValidCNPJ('00000000000000')).toBe(false);
      expect(isValidCNPJ('11111111111111')).toBe(false);
    });

    it('deve rejeitar comprimentos incorretos', () => {
      expect(isValidCNPJ('123')).toBe(false);
      expect(isValidCNPJ(null)).toBe(false);
    });
  });

  describe('isValidDocument & getDocumentType', () => {
    it('deve detectar tipo e validar documento unificado', () => {
      expect(isValidDocument('529.982.247-25')).toBe(true);
      expect(isValidDocument('11.222.333/0001-81')).toBe(true);
      expect(isValidDocument('123456789')).toBe(false);

      expect(getDocumentType('529.982.247-25')).toBe('F');
      expect(getDocumentType('11.222.333/0001-81')).toBe('J');
      expect(getDocumentType('123')).toBe(null);
    });
  });

  describe('formatCPF, formatCNPJ & formatDocument', () => {
    it('deve formatar CPF com mascara 000.000.000-00', () => {
      expect(formatCPF('52998224725')).toBe('529.982.247-25');
    });

    it('deve formatar CNPJ com mascara 00.000.000/0000-00', () => {
      expect(formatCNPJ('11222333000181')).toBe('11.222.333/0001-81');
    });

    it('deve formatar qualquer documento automaticamente por tamanho', () => {
      expect(formatDocument('52998224725')).toBe('529.982.247-25');
      expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81');
      expect(formatDocument('123')).toBe('123');
    });
  });
});
