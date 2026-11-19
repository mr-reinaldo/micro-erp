import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { ENCRYPTION_KEY_ALIAS, ENCRYPTION_KEY_BYTES } from './constants';

// ============================================================================
// Gerenciamento da Chave de Criptografia — Android Keystore
// ============================================================================
//
// A chave NUNCA é hardcoded nem exposta em logs/backups.
//
// Fluxo:
//   1ª execução → expo-crypto gera 32 bytes aleatórios (CSPRNG)
//                → converte para hex (64 caracteres)
//                → armazena no Android Keystore via expo-secure-store
//   Próximas   → recupera do Keystore
//
// Mesmo que o arquivo .db seja extraído do dispositivo (root/debug),
// ele é inútil sem a chave do hardware seguro do Android.
// ============================================================================

/**
 * Retorna a chave de criptografia hex (64 chars = 256 bits).
 * Se não existir, gera uma nova e persiste no Android Keystore.
 */
export async function getOrCreateEncryptionKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(ENCRYPTION_KEY_ALIAS);

  if (existing) {
    return existing;
  }

  // Gerar chave com CSPRNG (Cryptographically Secure Pseudo-Random Number Generator)
  const randomBytes = Crypto.getRandomBytes(ENCRYPTION_KEY_BYTES);

  // Converter para string hexadecimal (64 caracteres)
  const hexKey = Array.from(randomBytes, (byte: number) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

  // Persistir no Android Keystore
  await SecureStore.setItemAsync(ENCRYPTION_KEY_ALIAS, hexKey);

  return hexKey;
}

/**
 * Verifica se já existe uma chave de criptografia armazenada.
 * Útil para detectar primeira execução ou reset do app.
 */
export async function hasEncryptionKey(): Promise<boolean> {
  const key = await SecureStore.getItemAsync(ENCRYPTION_KEY_ALIAS);
  return key !== null;
}

/**
 * Remove a chave de criptografia do Keystore.
 *
 * ⚠️  CUIDADO: Após chamar esta função, o banco de dados existente
 * torna-se IRRECUPERÁVEL. Use apenas para reset completo do app.
 */
export async function deleteEncryptionKey(): Promise<void> {
  await SecureStore.deleteItemAsync(ENCRYPTION_KEY_ALIAS);
}
