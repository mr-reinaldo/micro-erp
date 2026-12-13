import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { ENCRYPTION_KEY_ALIAS, ENCRYPTION_KEY_BYTES } from './constants';

const HEX_ENCRYPTION_KEY_REGEX = /^[0-9a-f]{64}$/i;

/**
 * Valida se a chave possui exatamente 64 dígitos hexadecimais (256 bits),
 * prevenindo injeção ou uso de segredo corrompido antes de abrir o banco.
 */
export function isValidHexEncryptionKey(key: unknown): key is string {
  return typeof key === 'string' && HEX_ENCRYPTION_KEY_REGEX.test(key);
}

/**
 * Retorna a chave de criptografia hex (64 chars = 256 bits).
 * Se não existir, gera uma nova e persiste no Android Keystore.
 */
export async function getOrCreateEncryptionKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(ENCRYPTION_KEY_ALIAS);

  if (existing !== null) {
    if (!isValidHexEncryptionKey(existing)) {
      throw new Error('Chave criptográfica local inválida ou adulterada no cofre do dispositivo.');
    }
    return existing;
  }

  // Gerar chave com CSPRNG (Cryptographically Secure Pseudo-Random Number Generator)
  const randomBytes = Crypto.getRandomBytes(ENCRYPTION_KEY_BYTES);

  // Converter para string hexadecimal (64 caracteres)
  const hexKey = Array.from(randomBytes, (byte: number) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

  if (!isValidHexEncryptionKey(hexKey)) {
    throw new Error('Falha ao gerar chave criptográfica válida.');
  }

  // Persistir no Android Keystore / iOS Keychain
  await SecureStore.setItemAsync(ENCRYPTION_KEY_ALIAS, hexKey);

  return hexKey;
}

/**
 * Verifica se já existe uma chave de criptografia armazenada e válida.
 */
export async function hasEncryptionKey(): Promise<boolean> {
  const key = await SecureStore.getItemAsync(ENCRYPTION_KEY_ALIAS);
  return isValidHexEncryptionKey(key);
}

/**
 * Remove a chave de criptografia do Keystore.
 *
 * CUIDADO: Após chamar esta função, o banco de dados existente
 * torna-se IRRECUPERÁVEL. Use apenas para reset completo do app.
 */
export async function deleteEncryptionKey(): Promise<void> {
  await SecureStore.deleteItemAsync(ENCRYPTION_KEY_ALIAS);
}
