import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { readFileSync } from 'fs';
import * as schema from '@/database/schema';

export function createTestDatabase() {
  const sqlite = new Database(':memory:');
  const schemaSql = readFileSync('schema.sql', 'utf8');
  sqlite.run(schemaSql);

  const db = drizzle(sqlite, { schema });

  return {
    sqlite,
    db: db as any,
  };
}
