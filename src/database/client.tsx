import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as SQLite from 'expo-sqlite';

import { DATABASE_NAME } from './constants';
import { getOrCreateEncryptionKey } from './crypto-key';
import { applyDatabaseMigrations } from './migrations';
import * as schema from './schema';

// ============================================================================
// Tipos
// ============================================================================

/** Instância Drizzle tipada com o schema completo */
export type Database = ReturnType<typeof drizzle<typeof schema>>;

interface DatabaseContextValue {
  /** Instância Drizzle para queries type-safe */
  db: Database;
  /** Instância raw expo-sqlite para operações de baixo nível */
  sqlite: SQLite.SQLiteDatabase;
}

// ============================================================================
// Context (nunca exposto diretamente — use os hooks abaixo)
// ============================================================================

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

// ============================================================================
// Hooks Públicos
// ============================================================================

/**
 * Retorna a instância Drizzle para queries type-safe.
 *
 * @example
 * ```ts
 * const db = useDatabase();
 * const clientes = await db.select().from(schema.clientes);
 * ```
 */
export function useDatabase(): Database {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error(
      'useDatabase() deve ser usado dentro de <DatabaseProvider>. ' +
        'Verifique se o _layout.tsx está encapsulando a árvore corretamente.',
    );
  }
  return ctx.db;
}

/**
 * Retorna a instância raw expo-sqlite para operações não cobertas pelo Drizzle.
 * Use apenas quando necessário (ex: PRAGMA, execAsync com SQL customizado).
 */
export function useSQLite(): SQLite.SQLiteDatabase {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error(
      'useSQLite() deve ser usado dentro de <DatabaseProvider>. ' +
        'Verifique se o _layout.tsx está encapsulando a árvore corretamente.',
    );
  }
  return ctx.sqlite;
}

// ============================================================================
// Provider
// ============================================================================

interface DatabaseProviderProps {
  children: React.ReactNode;
}

type ProviderState =
  | { status: 'loading' }
  | { status: 'ready'; value: DatabaseContextValue }
  | { status: 'error'; error: Error };

/**
 * Provider que inicializa o banco de dados criptografado.
 *
 * Fluxo de inicialização (executado UMA vez no mount):
 *
 * 1. Busca/gera chave AES-256 no Android Keystore (via SecureStore)
 * 2. Abre o banco com expo-sqlite (openDatabaseSync)
 * 3. Define PRAGMA key IMEDIATAMENTE (SQLCipher — deve ser a 1ª operação)
 * 4. Verifica se SQLCipher está ativo (PRAGMA cipher_version)
 * 5. Configura PRAGMAs de performance (WAL, foreign_keys, cache)
 * 6. Aplica migrations pendentes do banco
 * 7. Cria instância Drizzle tipada
 * 8. Disponibiliza via Context para toda a árvore React
 */
export function DatabaseProvider({ children }: DatabaseProviderProps) {
  const [state, setState] = useState<ProviderState>({ status: 'loading' });

  useEffect(() => {
    let mounted = true;

    async function initDatabase() {
      try {
        // ── 1. Chave de criptografia ──────────────────────────────────
        const encryptionKey = await getOrCreateEncryptionKey();

        // ── 2. Abrir banco ────────────────────────────────────────────
        const sqlite = SQLite.openDatabaseSync(DATABASE_NAME);

        // ── 3. PRAGMA key — DEVE ser a primeira operação ─────────────
        // Formato "x'...'" = raw hex key (256 bits), sem PBKDF2
        sqlite.execSync(`PRAGMA key = "x'${encryptionKey}'";`);

        // ── 4. Verificar SQLCipher ────────────────────────────────────
        const cipherCheck = sqlite.getFirstSync<{ cipher_version: string }>(
          'PRAGMA cipher_version;',
        );

        const isExpoGo =
          Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

        if (!cipherCheck?.cipher_version) {
          if (isExpoGo) {
            console.warn(
              '[DatabaseProvider] AVISO: Executando dentro do Expo Go (SQLite sem SQLCipher compilado). ' +
                'A criptografia AES-256 total estará ativa em builds nativos (dev-client/APK).',
            );
          } else {
            throw new Error(
              'SQLCipher não está ativo. Certifique-se de que:\n' +
                '  1. "useSQLCipher": true está configurado no app.json\n' +
                '  2. Você está usando um Development Build (não Expo Go)\n' +
                '  3. Executou "npx expo prebuild" ou "eas build" após a configuração',
            );
          }
        }

        // ── 5. PRAGMAs de performance e segurança ─────────────────────
        sqlite.execSync(`
          PRAGMA foreign_keys = ON;
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = NORMAL;
          PRAGMA temp_store = MEMORY;
          PRAGMA cache_size = -16000;
        `);

        // ── 6. Aplicar migrations pendentes ────────────────────────────
        applyDatabaseMigrations(sqlite);

        // ── 7. Criar instância Drizzle ────────────────────────────────
        const db = drizzle(sqlite, { schema });

        // ── 8. Disponibilizar ─────────────────────────────────────────
        if (mounted) {
          setState({ status: 'ready', value: { db, sqlite } });
          SplashScreen.hideAsync().catch(() => {});
        }
      } catch (err) {
        console.error('[DatabaseProvider] Falha na inicialização:', err);
        if (mounted) {
          setState({
            status: 'error',
            error: err instanceof Error ? err : new Error(String(err)),
          });
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    }

    initDatabase();

    return () => {
      mounted = false;
    };
  }, []);

  // ── Estados de carregamento ──────────────────────────────────────────

  if (state.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#208AEF" />
        <Text style={styles.loadingText}>Inicializando banco seguro…</Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Erro ao inicializar o banco</Text>
        <Text style={styles.errorMessage}>{state.error.message}</Text>
      </View>
    );
  }

  // ── Banco pronto ─────────────────────────────────────────────────────

  return (
    <DatabaseContext.Provider value={state.value}>
      {children}
    </DatabaseContext.Provider>
  );
}

// ============================================================================
// Estilos
// ============================================================================

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748B',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
});
