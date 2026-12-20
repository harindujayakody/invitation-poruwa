import { CONSENT_VERSION, consentInput } from '@suba/shared';
import { and, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import type { Auth } from './auth';
import type { Db } from './db';
import {
  block,
  consent,
  interest,
  kycCheck,
  message,
  paymentOrder,
  profile,
  profilePrompt,
  profileView,
  report,
  savedSearch,
  subscription,
  user,
} from './db/schema';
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

  app.get('/api/me', async (c) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    const [agreed] = await db.select().from(consent).where(eq(consent.userId, user.id));
    return c.json({
      id: user.id,
      phoneNumber: (user as { phoneNumber?: string }).phoneNumber,
      role: user.role,
      consent: agreed?.version === CONSENT_VERSION ? agreed.version : null,
    });
  });

  app.post('/api/me/consent', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    const parsed = consentInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid' }, 400);
    const row = { userId: me.id, version: parsed.data.version, acceptedAt: new Date() };
    await db.insert(consent).values(row).onConflictDoUpdate({ target: consent.userId, set: row });
    return c.json({ consent: row.version });
  });

  // Everything stored about me, for the PDPA right of access. Other members' rows appear only as profile ids.
  app.get('/api/me/export', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    const profiles = await db
      .select()
      .from(profile)
      .where(or(eq(profile.userId, me.id), eq(profile.createdBy, me.id)));
    const ids = profiles.map((p) => p.id);
    const own = profiles.find((p) => p.userId === me.id)?.id;
    const mine = <T>(rows: Promise<T[]>) => (ids.length ? rows : Promise.resolve([] as T[]));
    const [u] = await db.select({ id: user.id, phoneNumber: user.phoneNumber, createdAt: user.createdAt }).from(user).where(eq(user.id, me.id));
    return c.json({
      exportedAt: new Date().toISOString(),
      account: u,
      consent: (await db.select().from(consent).where(eq(consent.userId, me.id)))[0] ?? null,
      profiles,
      prompts: await mine(db.select().from(profilePrompt).where(inArray(profilePrompt.profileId, ids))),
      idChecks: await db.select({ provider: kycCheck.provider, result: kycCheck.result, checkedAt: kycCheck.checkedAt }).from(kycCheck).where(eq(kycCheck.userId, me.id)),
      savedSearches: await db.select().from(savedSearch).where(eq(savedSearch.userId, me.id)),
      interests: own ? await db.select().from(interest).where(or(eq(interest.fromProfileId, own), eq(interest.toProfileId, own))) : [],
      messagesSent: own ? await db.select().from(message).where(eq(message.senderProfileId, own)) : [],
      blocks: own ? await db.select().from(block).where(eq(block.blockerId, own)) : [],
      reportsMade: own
        ? await db.select({ profileId: report.profileId, reason: report.reason, details: report.details, createdAt: report.createdAt }).from(report).where(eq(report.reporterProfileId, own))
        : [],
      profilesViewed: own ? await db.select().from(profileView).where(eq(profileView.viewerProfileId, own)) : [],
      subscriptions: await db.select().from(subscription).where(eq(subscription.userId, me.id)),
      payments: await db.select().from(paymentOrder).where(eq(paymentOrder.userId, me.id)),
    });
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
