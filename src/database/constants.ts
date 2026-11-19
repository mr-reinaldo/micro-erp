// ============================================================================
// Constantes do Banco de Dados
// ============================================================================

/** Nome do arquivo do banco de dados criptografado */
export const DATABASE_NAME = 'micro-erp.db';

/**
 * Alias usado no Android Keystore (via expo-secure-store) para armazenar
 * a chave de criptografia AES-256 do SQLCipher.
 *
 * Caracteres permitidos pelo SecureStore: alfanuméricos, '.', '-', '_'
 */
export const ENCRYPTION_KEY_ALIAS = 'micro_erp_db_key';

/** Tamanho da chave em bytes (32 bytes = 256 bits) */
export const ENCRYPTION_KEY_BYTES = 32;

/**
 * Versão atual do schema SQL.
 * Incrementar a cada migration estrutural adicionada.
 * Persistido em `PRAGMA user_version` após cada migration concluída.
 */
export const CURRENT_SCHEMA_VERSION = 1;
