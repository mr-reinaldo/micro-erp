import type { SQLiteDatabase } from 'expo-sqlite';

import initialSchema from '../../schema.sql';
import { CURRENT_SCHEMA_VERSION } from './constants';

interface DatabaseMigration {
  version: number;
  sql: string;
}

const migrations: DatabaseMigration[] = [{ version: 1, sql: initialSchema }];

export function applyDatabaseMigrations(database: SQLiteDatabase): void {
  const latestMigrationVersion = migrations[migrations.length - 1]?.version ?? 0;
  if (latestMigrationVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `A versão declarada (${CURRENT_SCHEMA_VERSION}) não corresponde à última migration (${latestMigrationVersion}).`,
    );
  }

  const currentVersion =
    database.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;

  if (currentVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `O banco está na versão ${currentVersion}, mas este app suporta até ${CURRENT_SCHEMA_VERSION}.`,
    );
  }

  let appliedVersion = currentVersion;
  for (const migration of migrations) {
    if (migration.version <= currentVersion) {
      continue;
    }

    if (migration.version !== appliedVersion + 1) {
      throw new Error(`Migration ${appliedVersion + 1} não foi encontrada.`);
    }

    database.execSync('BEGIN IMMEDIATE');

    try {
      database.execSync(migration.sql);
      database.execSync(`PRAGMA user_version = ${migration.version}`);
      database.execSync('COMMIT');
      appliedVersion = migration.version;
    } catch (error) {
      database.execSync('ROLLBACK');
      throw error;
    }
  }

  if (appliedVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(`O banco não possui migration para a versão ${CURRENT_SCHEMA_VERSION}.`);
  }
}
