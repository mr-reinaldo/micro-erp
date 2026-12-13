import { describe, expect, it, mock } from 'bun:test';

mock.module('expo-crypto', () => ({
  getRandomBytes: (len: number) => new Uint8Array(len).fill(0xab),
}));

mock.module('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));

const { isValidHexEncryptionKey } = await import('@/database/crypto-key');

describe('Database: Crypto Key Validation', () => {
  it('deve aceitar apenas chaves hexadecimais válidas de exatamente 64 caracteres (256 bits)', () => {
    expect(isValidHexEncryptionKey('a'.repeat(64))).toBe(true);
    expect(isValidHexEncryptionKey('0123456789abcdefABCDEF0123456789abcdefABCDEF0123456789abcdef0123')).toBe(true);
  });

  it('deve rejeitar payloads maliciosos, comprimentos incorretos e caracteres não hexadecimais', () => {
    expect(isValidHexEncryptionKey("' OR 1=1 --")).toBe(false);
    expect(isValidHexEncryptionKey('a'.repeat(63))).toBe(false);
    expect(isValidHexEncryptionKey('a'.repeat(65))).toBe(false);
    expect(isValidHexEncryptionKey('z'.repeat(64))).toBe(false);
    expect(isValidHexEncryptionKey(null)).toBe(false);
    expect(isValidHexEncryptionKey(undefined)).toBe(false);
  });
});
