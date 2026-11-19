import { describe, it, expect } from 'bun:test';
import { cleanPhone, isValidPhone, formatPhone } from '@/utils/phone';

describe('Utils: Phone', () => {
  describe('cleanPhone', () => {
    it('deve remover caracteres especiais de telefone', () => {
      expect(cleanPhone('(11) 98765-4321')).toBe('11987654321');
      expect(cleanPhone('+55 11 3333-4444')).toBe('551133334444');
      expect(cleanPhone(null)).toBe('');
    });
  });

  describe('isValidPhone', () => {
    it('deve validar celulares de 11 digitos com 9 apos DDD', () => {
      expect(isValidPhone('11987654321')).toBe(true);
      expect(isValidPhone('(21) 99999-8888')).toBe(true);
    });

    it('deve validar telefones fixos de 10 digitos', () => {
      expect(isValidPhone('1133334444')).toBe(true);
      expect(isValidPhone('(41) 3222-1111')).toBe(true);
    });

    it('deve rejeitar celular com 11 digitos que nao comece com 9', () => {
      expect(isValidPhone('11887654321')).toBe(false);
    });

    it('deve rejeitar DDDs invalidos (menor que 11)', () => {
      expect(isValidPhone('05987654321')).toBe(false);
    });

    it('deve rejeitar tamanhos incorretos', () => {
      expect(isValidPhone('12345')).toBe(false);
      expect(isValidPhone(null)).toBe(false);
    });
  });

  describe('formatPhone', () => {
    it('deve formatar celular de 11 digitos para (XX) XXXXX-XXXX', () => {
      expect(formatPhone('11987654321')).toBe('(11) 98765-4321');
    });

    it('deve formatar fixo de 10 digitos para (XX) XXXX-XXXX', () => {
      expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
    });

    it('deve retornar a string limpa se nao casar com tamanho padrao', () => {
      expect(formatPhone('12345')).toBe('12345');
    });
  });
});
