import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import type { Auth } from './auth';
import type { Db } from './db';
import { profile, user } from './db/schema';
import { billingRoutes } from './billing';
import { chatRoutes, interestRoutes } from './connections';
import { kycRoutes, moderationRoutes } from './moderation';
import { peopleRoutes } from './people';
import { profileRoutes } from './profiles';
import { blockRoutes, reportRoutes } from './safety';

export function createApp(auth: Auth, db: Db) {
  const app = new Hono<{ Variables: { user: Auth['$Infer']['Session']['user'] | null } }>();

  app.use(
    '/api/*',
    cors({
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE'],
      origin: (origin) => (['http://localhost:8081', ...(process.env.TRUSTED_ORIGINS?.split(',') ?? [])].includes(origin) ? origin : null),
      credentials: true,
    }),
  );

  app.get('/health', (c) => c.json({ ok: true }));
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

  app.use('/api/*', async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    c.set('user', session?.user ?? null);
    await next();
  });

  app.get('/api/me', (c) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    return c.json({ id: user.id, phoneNumber: (user as { phoneNumber?: string }).phoneNumber, role: user.role });
  });

  // Deletes my account and everything that is only mine. Staff accounts are removed by an admin.
  app.delete('/api/me', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    if (me.role === 'moderator' || me.role === 'admin') return c.json({ error: 'staff_account' }, 409);
    // Profiles I made for family members who have since confirmed them stay theirs.
    await db
      .update(profile)
      .set({ createdBy: sql`${profile.userId}` })
      .where(and(eq(profile.createdBy, me.id), isNotNull(profile.userId), ne(profile.userId, me.id)));
    await db.delete(user).where(eq(user.id, me.id));
    return c.json({ deleted: true });
  });

  app.route('/api/profiles', profileRoutes(db));
  app.route('/api/moderation', moderationRoutes(db));
  app.route('/api/kyc', kycRoutes(db));
  app.route('/api/people', peopleRoutes(db));
  app.route('/api/interests', interestRoutes(db));
  app.route('/api/chats', chatRoutes(db));
  app.route('/api/reports', reportRoutes(db));
  app.route('/api/blocks', blockRoutes(db));
  app.route('/api/billing', billingRoutes(db));

  return app;
}
