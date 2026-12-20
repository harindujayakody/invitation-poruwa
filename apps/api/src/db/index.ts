import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema';

export type Db = ReturnType<typeof drizzlePostgres<typeof schema>>;

// Postgres when DATABASE_URL is set; otherwise an in-process PGlite database, so dev and tests need no server.
export function createDb(url = process.env.DATABASE_URL): Db {
  if (url) return drizzlePostgres(postgres(url), { schema });
  // shortcut: PGlite in memory (or ./.pglite when PGLITE_DIR is set); fine for dev and tests, never for production.
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR), { schema }) as unknown as Db;
}
