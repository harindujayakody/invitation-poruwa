import { pushTokenInput } from '@suba/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';

import type { Db } from './db';
import { pushToken } from './db/schema';

export type Push = { title: string; body: string; url: string };
type Sender = (messages: object[]) => Promise<{ data?: { status: string; details?: { error?: string } }[] }>;

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

// Sends through Expo's push service, which forwards to Firebase (Android) and APNs (iOS).
let sender: Sender = async (messages) => {
  const res = await fetch(EXPO_PUSH, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(process.env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}) },
    body: JSON.stringify(messages),
  });
  return res.json();
};
// Tests swap the sender; without a swap nothing leaves a test run.
let swapped = false;
export const setPushSender = (s: Sender) => {
  sender = s;
  swapped = true;
};
const enabled = () => process.env.NODE_ENV !== 'test' || swapped;

// Pushes to every phone of these members. Dead tokens are removed; a failed push never fails the caller.
export async function push(db: Db, userIds: string[], p: Push) {
  if (!userIds.length || !enabled()) return;
  const tokens = await db.select().from(pushToken).where(inArray(pushToken.userId, userIds));
  if (!tokens.length) return;
  try {
    const { data = [] } = await sender(tokens.map((t) => ({ to: t.token, title: p.title, body: p.body, data: { url: p.url }, sound: 'default' })));
    const dead = tokens.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered').map((t) => t.token);
    if (dead.length) await db.delete(pushToken).where(inArray(pushToken.token, dead));
  } catch (e) {
    console.error('[push] failed', e);
  }
}

// A phone registers its token after sign-in, and removes it on sign-out.
export function pushRoutes(db: Db) {
  const app = new Hono<{ Variables: { user: { id: string } | null } }>();
  app.use('*', async (c, next) => (c.get('user') ? next() : c.json({ error: 'unauthorized' }, 401)));

  app.put('/', async (c) => {
    const parsed = pushTokenInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const row = { ...parsed.data, userId: c.get('user')!.id, updatedAt: new Date() };
    await db.insert(pushToken).values(row).onConflictDoUpdate({ target: pushToken.token, set: row });
    return c.json({ ok: true });
  });

  app.delete('/', async (c) => {
    const parsed = pushTokenInput.pick({ token: true }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid' }, 400);
    await db.delete(pushToken).where(and(eq(pushToken.token, parsed.data.token), eq(pushToken.userId, c.get('user')!.id)));
    return c.json({ ok: true });
  });

  return app;
}
