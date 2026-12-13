import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as SQLite from 'expo-sqlite';
import { Logo } from '@/components/brand/Logo';
import { AppButton } from '@/components/ui/app-button';
import { useAppTheme } from '@/hooks/use-app-theme';

import { DATABASE_NAME } from './constants';
import {
  deleteEncryptionKey,
  getOrCreateEncryptionKey,
  isValidHexEncryptionKey,
} from './crypto-key';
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
  const [resetandoCofre, setResetandoCofre] = useState(false);
  const [initAttempt, setInitAttempt] = useState(0);
  const { colors } = useAppTheme();

  useEffect(() => {
    let mounted = true;
    let openedDb: SQLite.SQLiteDatabase | null = null;

    async function initDatabase() {
      try {
        setState({ status: 'loading' });

        // ── 1. Chave de criptografia ──────────────────────────────────
        const encryptionKey = await getOrCreateEncryptionKey();
        if (!isValidHexEncryptionKey(encryptionKey)) {
          throw new Error('Formato de chave criptográfica inválido.');
        }

        // ── 2. Abrir banco ────────────────────────────────────────────
        const sqlite = SQLite.openDatabaseSync(DATABASE_NAME);
        openedDb = sqlite;

        // ── 3. PRAGMA key — DEVE ser a primeira operação ─────────────
        // Formato "x'...'" = raw hex key (256 bits), sem PBKDF2
        sqlite.execSync(`PRAGMA key = "x'${encryptionKey}'";`);

        // ── 4. Verificar SQLCipher (Fail-Closed em Produção!) ─────────
        const cipherCheck = sqlite.getFirstSync<{ cipher_version: string }>(
          'PRAGMA cipher_version;',
        );

        if (!cipherCheck?.cipher_version) {
          if (!__DEV__) {
            throw new Error(
              'Execução bloqueada por segurança: o módulo nativo SQLCipher (AES-256) não está ativo neste binário de produção.',
            );
          }
          console.warn(
            '[DatabaseProvider] AVISO DEV: SQLite padrão em execução (SQLCipher ausente no runtime de desenvolvimento).',
          );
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
        try {
          openedDb?.closeSync();
        } catch {
          // ignora fechamento secundário
        }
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
  }, [initAttempt]);

  const confirmarRecriacaoCofre = useCallback(() => {
    Alert.alert(
      'Recriar Cofre Local',
      'Esta ação apaga o arquivo de banco ilegível/corrompido neste aparelho e gera uma nova chave limpa no Android Keystore. Após recriar, você poderá importar seu arquivo de Backup JSON na aba Mais. Deseja prosseguir?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Recriar Cofre',
          style: 'destructive',
          onPress: async () => {
            try {
              setResetandoCofre(true);
              try {
                SQLite.deleteDatabaseSync(DATABASE_NAME);
              } catch {
                // caso já não exista
              }
              await deleteEncryptionKey();
              setInitAttempt((n) => n + 1);
            } catch (e: any) {
              Alert.alert('Erro ao recriar cofre', e.message ?? String(e));
            } finally {
              setResetandoCofre(false);
            }
          },
        },
      ],
    );
  }, []);

  // ── Estados de carregamento ──────────────────────────────────────────

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Logo variant="tile" height={64} />
        <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 20 }} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Inicializando cofre local…
        </Text>
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Logo variant="tile" height={60} />
        <Text style={[styles.errorTitle, { color: colors.danger, marginTop: 18 }]}>
          Não foi possível abrir o cofre local
        </Text>
        <Text style={[styles.errorMessage, { color: colors.textSecondary }]}>
          {__DEV__
            ? state.error.message
            : 'Não foi possível abrir os dados protegidos deste aparelho. Tente novamente ou recrie o armazenamento local para restaurar um backup.'}
        </Text>
        <View style={{ width: '100%', maxWidth: 320, marginTop: 22, gap: 10 }}>
          <AppButton
            title="Tentar Novamente"
            onPress={() => setInitAttempt((n) => n + 1)}
            variant="primary"
            size="md"
          />
          <AppButton
            title="Recriar Cofre Limpo e Restaurar Backup"
            onPress={confirmarRecriacaoCofre}
            loading={resetandoCofre}
            variant="outline"
            size="md"
          />
        </View>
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
