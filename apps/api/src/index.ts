import { serve } from '@hono/node-server';

import { createApp } from './app';
import { createAuth } from './auth';
import { createDb } from './db';
import { migrate } from './db/migrate';

const db = createDb();
await migrate(db);
const app = createApp(createAuth(db), db);
const port = Number(process.env.PORT ?? 3000);
serve({ fetch: app.fetch, port }, () => console.log(`API on http://localhost:${port}`));
