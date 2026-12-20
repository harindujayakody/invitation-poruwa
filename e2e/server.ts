// Test-only: the real API on an empty in-memory database, plus the built web app, for Playwright.
// /e2e/* helpers read sign-in codes, fast-forward moderation and grant plans. Never deployed.
import { serve } from '@hono/node-server';
import { eq } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

import { createApp } from '../apps/api/src/app';
import { createAuth } from '../apps/api/src/auth';
import { grant } from '../apps/api/src/billing';
import { createDb } from '../apps/api/src/db';
import { migrate } from '../apps/api/src/db/migrate';
import { profile, user } from '../apps/api/src/db/schema';

const codes = new Map<string, string>();
const db = createDb('');
await migrate(db, '');
const app = createApp(
  createAuth(db, async (phone, code) => void codes.set(phone, code)),
  db,
);

const userId = async (phone: string) => (await db.select({ id: user.id }).from(user).where(eq(user.phoneNumber, phone)))[0]?.id;

async function helper(path: string): Promise<Response | null> {
  const [, , action, phone] = path.split('/');
  if (action === 'otp') return Response.json({ code: codes.get(phone) ?? null });
  if (action === 'live') {
    const id = await userId(phone);
    await db.update(profile).set({ status: 'live' }).where(eq(profile.userId, id!));
    return Response.json({ ok: true });
  }
  if (action === 'standard') {
    await grant(db, { userId: (await userId(phone))!, plan: 'standard', months: 1, source: 'payhere', externalId: `e2e-${phone}-${Date.now()}` });
    return Response.json({ ok: true });
  }
  return null;
}

serve({ port: 3000, fetch: async (req) => (new URL(req.url).pathname.startsWith('/e2e/') && (await helper(new URL(req.url).pathname))) || app.fetch(req) });

const dist = join(import.meta.dirname, '../apps/mobile/dist');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon' };
serve({
  port: 8081,
  fetch: async (req) => {
    const path = normalize(decodeURIComponent(new URL(req.url).pathname)).replace(/^([\\/])+/, '');
    const file = extname(path) ? join(dist, path) : join(dist, 'index.html'); // app routes fall back to the SPA
    try {
      return new Response(await readFile(file), { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  },
});
console.log('e2e: API on :3000, web on :8081');
