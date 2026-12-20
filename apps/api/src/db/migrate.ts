import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';

import type { Db } from './index';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
// Own journal table: suba-db also holds the old invitation app's tables and its drizzle journal.
const config = { migrationsFolder, migrationsTable: '__suba_api_migrations' };

export async function migrate(db: Db, url = process.env.DATABASE_URL) {
  if (url) await migratePostgres(db, config);
  else await migratePglite(db as never, config);
}

// `npm run db:migrate` runs this file directly.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createDb } = await import('./index');
  await migrate(createDb());
  console.log('Migrations applied');
  process.exit(0);
}
