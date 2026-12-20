import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';

import type { Db } from './index';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function migrate(db: Db, url = process.env.DATABASE_URL) {
  if (url) await migratePostgres(db, { migrationsFolder });
  else await migratePglite(db as never, { migrationsFolder });
}

// `npm run db:migrate` runs this file directly.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createDb } = await import('./index');
  await migrate(createDb());
  console.log('Migrations applied');
  process.exit(0);
}
