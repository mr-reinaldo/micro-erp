// ============================================================================
// Barrel export — API pública do módulo de banco de dados
// ============================================================================

// Provider e hooks
export { DatabaseProvider, useDatabase, useSQLite } from './client';
export type { Database } from './client';

// Schema (tabelas Drizzle + enums)
export * from './schema';

// Tipos inferidos (Select / Insert)
export * from './types';

// Utilitários de chave
export { getOrCreateEncryptionKey, hasEncryptionKey } from './crypto-key';

// Constantes
export { DATABASE_NAME, CURRENT_SCHEMA_VERSION } from './constants';
