import { CONSENT_VERSION, consentInput } from '@suba/shared';
import { eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { googleConfigured, type Auth } from './auth';
import type { Db } from './db';
import {
  adView,
  block,
  consent,
  kycCheck,
  message,
  paymentOrder,
  profile,
  profilePhoto,
  profilePrompt,
  pushToken,
  report,
  savedSearch,
  searchHistory,
  subscription,
  suggestion,
  user,
} from './db/schema';
import { billingRoutes } from './billing';
import { adRoutes, savedSearchRoutes } from './ads';
import { photoKeysOf, photoRoutes } from './photos';
import { pushRoutes } from './push';
import { storeFromEnv, type Store } from './storage';
import { suggestionRoutes } from './suggestions';
import { chatRoutes } from './chats';
import { kycRoutes, moderationRoutes } from './moderation';
import { profileRoutes } from './profiles';
import { blockRoutes, reportRoutes } from './safety';

export function createApp(auth: Auth, db: Db, store: Store | null = storeFromEnv()) {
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
  // Which sign-in methods the app should offer.
  app.get('/api/auth-options', (c) => c.json({ google: googleConfigured() }));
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
      .where(eq(profile.userId, me.id));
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
      photos: await mine(db.select({ id: profilePhoto.id, createdAt: profilePhoto.createdAt }).from(profilePhoto).where(inArray(profilePhoto.profileId, ids))),
      idChecks: await db.select({ provider: kycCheck.provider, result: kycCheck.result, checkedAt: kycCheck.checkedAt }).from(kycCheck).where(eq(kycCheck.userId, me.id)),
      savedSearches: await db.select().from(savedSearch).where(eq(savedSearch.userId, me.id)),
      messagesSent: own ? await db.select().from(message).where(eq(message.senderProfileId, own)) : [],
      blocks: own ? await db.select().from(block).where(eq(block.blockerId, own)) : [],
      reportsMade: own
        ? await db.select({ profileId: report.profileId, reason: report.reason, details: report.details, createdAt: report.createdAt }).from(report).where(eq(report.reporterProfileId, own))
        : [],
      subscriptions: await db.select().from(subscription).where(eq(subscription.userId, me.id)),
      payments: await db.select().from(paymentOrder).where(eq(paymentOrder.userId, me.id)),
      adsViewed: await db.select({ profileId: adView.profileId, day: adView.day }).from(adView).where(eq(adView.userId, me.id)),
      searchHistory: await db.select({ filters: searchHistory.filters, createdAt: searchHistory.createdAt }).from(searchHistory).where(eq(searchHistory.userId, me.id)),
      suggestions: await db.select({ profileId: suggestion.profileId, day: suggestion.day }).from(suggestion).where(eq(suggestion.userId, me.id)),
      pushDevices: await db.select({ platform: pushToken.platform, updatedAt: pushToken.updatedAt }).from(pushToken).where(eq(pushToken.userId, me.id)),
    });
  });

  // Deletes my account and everything that is only mine. Staff accounts are removed by an admin.
  app.delete('/api/me', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    if (me.role === 'moderator' || me.role === 'admin') return c.json({ error: 'staff_account' }, 409);
    // Files first: the rows that name them go with the account.
    const keys = await photoKeysOf(db, me.id);
    await store?.remove(keys);
    await db.delete(user).where(eq(user.id, me.id));
    return c.json({ deleted: true });
  });

  app.route('/api/profiles', profileRoutes(db));
  app.route('/api/photos', photoRoutes(db, store));
  app.route('/api/moderation', moderationRoutes(db));
  app.route('/api/kyc', kycRoutes(db));
  app.route('/api/ads', adRoutes(db));
  app.route('/api/searches', savedSearchRoutes(db));
  app.route('/api/suggestions', suggestionRoutes(db));
  app.route('/api/push-tokens', pushRoutes(db));
  app.route('/api/chats', chatRoutes(db));
  app.route('/api/reports', reportRoutes(db));
  app.route('/api/blocks', blockRoutes(db));
  app.route('/api/billing', billingRoutes(db));

  return app;
}
