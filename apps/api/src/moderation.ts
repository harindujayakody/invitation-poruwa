import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';

import type { Db } from './db';
import { kycCheck, moderationItem, profile, profilePrompt } from './db/schema';

type Me = { id: string; role?: string | null };
type Env = { Variables: { user: Me | null } };

const rejectInput = z.object({ reason: z.string().trim().min(3).max(500) });

// Latest ID check result per user: 'passed', 'failed' or null when there is none.
export async function kycStatus(db: Db, userId: string) {
  const [last] = await db.select({ result: kycCheck.result }).from(kycCheck).where(eq(kycCheck.userId, userId)).orderBy(desc(kycCheck.checkedAt)).limit(1);
  return last?.result ?? null;
}

// The review queue for moderators: profiles waiting for review, oldest first.
export function moderationRoutes(db: Db) {
  const app = new Hono<Env>();

  app.use('*', async (c, next) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    if (me.role !== 'moderator' && me.role !== 'admin') return c.json({ error: 'forbidden' }, 403);
    await next();
  });

  app.get('/queue', async (c) => {
    const rows = await db.select().from(profile).where(eq(profile.status, 'in_review')).orderBy(asc(profile.updatedAt));
    const ids = rows.map((r) => r.id);
    const prompts = ids.length ? await db.select().from(profilePrompt).where(inArray(profilePrompt.profileId, ids)) : [];
    return c.json(
      await Promise.all(
        rows.map(async (r) => ({
          ...r,
          prompts: prompts.filter((p) => p.profileId === r.id).map(({ prompt, answer }) => ({ prompt, answer })),
          kyc: r.userId ? await kycStatus(db, r.userId) : null,
        })),
      ),
    );
  });

  async function waiting(id: string, me: Me) {
    const [row] = await db.select().from(profile).where(and(eq(profile.id, id), eq(profile.status, 'in_review')));
    if (!row) return { error: 'not_found' as const };
    if (row.userId === me.id || row.createdBy === me.id) return { error: 'own_profile' as const };
    return { row };
  }

  // A profile goes live only with a passed ID check and a moderator's approval.
  app.post('/:id/approve', async (c) => {
    const me = c.get('user')!;
    const found = await waiting(c.req.param('id'), me);
    if ('error' in found) return c.json({ error: found.error }, found.error === 'not_found' ? 404 : 403);
    if (!found.row.userId || (await kycStatus(db, found.row.userId)) !== 'passed') return c.json({ error: 'id_not_verified' }, 409);
    await db.update(profile).set({ status: 'live', updatedAt: new Date() }).where(eq(profile.id, found.row.id));
    await db.insert(moderationItem).values({ id: crypto.randomUUID(), profileId: found.row.id, moderatorId: me.id, decision: 'approved' });
    return c.json({ status: 'live' });
  });

  // Sends the profile back to draft with a reason the member sees.
  app.post('/:id/reject', async (c) => {
    const me = c.get('user')!;
    const parsed = rejectInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const found = await waiting(c.req.param('id'), me);
    if ('error' in found) return c.json({ error: found.error }, found.error === 'not_found' ? 404 : 403);
    await db.update(profile).set({ status: 'draft', updatedAt: new Date() }).where(eq(profile.id, found.row.id));
    await db.insert(moderationItem).values({
      id: crypto.randomUUID(),
      profileId: found.row.id,
      moderatorId: me.id,
      decision: 'rejected',
      reason: parsed.data.reason,
    });
    return c.json({ status: 'draft' });
  });

  return app;
}

// The member's own ID check.
export function kycRoutes(db: Db) {
  const app = new Hono<Env>();

  app.use('*', async (c, next) => {
    if (!c.get('user')) return c.json({ error: 'unauthorized' }, 401);
    await next();
  });

  app.get('/me', async (c) => c.json({ status: await kycStatus(db, c.get('user')!.id) }));

  // shortcut: stands in for the KYC provider until one is chosen; replace with its start call and result webhook.
  app.post('/dev-pass', async (c) => {
    if (process.env.NODE_ENV === 'production') return c.json({ error: 'not_found' }, 404);
    await db.insert(kycCheck).values({ id: crypto.randomUUID(), userId: c.get('user')!.id, provider: 'dev', reference: 'dev', result: 'passed' });
    return c.json({ status: 'passed' });
  });

  return app;
}
