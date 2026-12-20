import { reportInput } from '@suba/shared';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';

import type { Db } from './db';
import { block, profile, report } from './db/schema';
import type { Env } from './people';

const blockInput = z.object({ profileId: z.string().min(1).max(64) });

// Reporting and blocking need my own profile, whatever its status: a member may pause first, then report.
const ownProfile = (db: Db) =>
  createMiddleware<Env>(async (c, next) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    const [me] = await db.select().from(profile).where(eq(profile.userId, user.id));
    if (!me) return c.json({ error: 'no_profile' }, 403);
    c.set('me', me);
    await next();
  });

async function blockProfile(db: Db, me: string, other: string) {
  await db.insert(block).values({ blockerId: me, blockedId: other }).onConflictDoNothing();
}

async function exists(db: Db, id: string) {
  return (await db.select({ id: profile.id }).from(profile).where(eq(profile.id, id))).length > 0;
}

export function reportRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', ownProfile(db));

  app.post('/', async (c) => {
    const me = c.get('me').id;
    const parsed = reportInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { profileId, reason, details, block: alsoBlock } = parsed.data;
    if (profileId === me || !(await exists(db, profileId))) return c.json({ error: 'not_found' }, 404);
    await db.insert(report).values({ id: crypto.randomUUID(), reporterProfileId: me, profileId, reason, details: details || null });
    if (alsoBlock) await blockProfile(db, me, profileId);
    return c.json({ reported: true, blocked: !!alsoBlock }, 201);
  });

  return app;
}

export function blockRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', ownProfile(db));

  // Only a name: a blocked member's profile may no longer be live.
  app.get('/', async (c) => {
    const rows = await db
      .select({ profileId: profile.id, displayName: profile.displayName, createdAt: block.createdAt })
      .from(block)
      .innerJoin(profile, eq(profile.id, block.blockedId))
      .where(eq(block.blockerId, c.get('me').id))
      .orderBy(desc(block.createdAt));
    return c.json(rows);
  });

  app.post('/', async (c) => {
    const me = c.get('me').id;
    const parsed = blockInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    if (parsed.data.profileId === me || !(await exists(db, parsed.data.profileId))) return c.json({ error: 'not_found' }, 404);
    await blockProfile(db, me, parsed.data.profileId);
    return c.json({ blocked: true }, 201);
  });

  app.delete('/:profileId', async (c) => {
    const deleted = await db
      .delete(block)
      .where(and(eq(block.blockerId, c.get('me').id), eq(block.blockedId, c.req.param('profileId'))))
      .returning({ id: block.blockedId });
    if (!deleted.length) return c.json({ error: 'not_found' }, 404);
    return c.json({ unblocked: true });
  });

  return app;
}
