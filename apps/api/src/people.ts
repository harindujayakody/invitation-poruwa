import { ADVANCED_FILTERS, hasFeature, savedSearchInput, searchFilters, type SearchFilters } from '@suba/shared';
import { and, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

import type { Db } from './db';
import { planOf } from './billing';
import { block, dailyMatch, interest, profile, profilePrompt, profileView, savedSearch } from './db/schema';
import { ageOn, slDay } from './matching';

type P = typeof profile.$inferSelect;
export type Env = { Variables: { user: { id: string } | null; me: P } };

const PAGE = 20;
const MAX_SAVED = 10;

// What one member may see of another: an age, never the birth date, phone number or account ids.
export async function toPublic(db: Db, rows: P[]) {
  const ids = rows.map((r) => r.id);
  const prompts = ids.length ? await db.select().from(profilePrompt).where(inArray(profilePrompt.profileId, ids)) : [];
  const today = slDay();
  return rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    age: ageOn(r.birthDate, today),
    gender: r.gender,
    city: r.city,
    abroadCountry: r.abroadCountry,
    religion: r.religion,
    motherTongue: r.motherTongue,
    maritalStatus: r.maritalStatus,
    education: r.education,
    profession: r.profession,
    heightCm: r.heightCm,
    about: r.about,
    prompts: prompts.filter((p) => p.profileId === r.id).map(({ prompt, answer }) => ({ prompt, answer })),
    // A profile is live only after a passed ID check, so every live profile carries both badges.
    badges: ['phone', 'id'] as const,
    managedByFamily: r.createdBy !== r.userId,
  }));
}

// True when neither profile has blocked the other.
export const notBlocked = (meId: string, other: AnyColumn = profile.id) =>
  sql`not exists (select 1 from ${block} where (${block.blockerId} = ${meId} and ${block.blockedId} = ${other}) or (${block.blockerId} = ${other} and ${block.blockedId} = ${meId}))`;

// An incognito profile shows only to people it sent an interest to.
const visibleTo = (meId: string) =>
  or(eq(profile.incognito, false), sql`exists (select 1 from ${interest} where ${interest.fromProfileId} = ${profile.id} and ${interest.toProfileId} = ${meId})`);

const VIEWS_SHOWN_DAYS = 30;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// YYYY-MM-DD of the day someone turned (or turns) `years` old, counted back from `day`.
function yearsBefore(day: string, years: number) {
  const [y, m, d] = day.split('-');
  return `${Number(y) - years}-${m}-${d}`;
}

export function conditions(me: P, f: Omit<SearchFilters, 'offset'>) {
  const today = slDay();
  const where: (SQL | undefined)[] = [eq(profile.status, 'live'), isNotNull(profile.userId), ne(profile.id, me.id), ne(profile.gender, me.gender), notBlocked(me.id), visibleTo(me.id)];
  if (f.q) {
    const q = `%${escapeLike(f.q)}%`;
    where.push(or(ilike(profile.displayName, q), ilike(profile.profession, q), ilike(profile.city, q)));
  }
  if (f.ageMin) where.push(lte(profile.birthDate, yearsBefore(today, f.ageMin)));
  if (f.ageMax) where.push(gt(profile.birthDate, yearsBefore(today, f.ageMax + 1)));
  if (f.religion?.length) where.push(inArray(profile.religion, f.religion));
  if (f.motherTongue?.length) where.push(inArray(profile.motherTongue, f.motherTongue));
  if (f.maritalStatus?.length) where.push(inArray(profile.maritalStatus, f.maritalStatus));
  if (f.city) where.push(ilike(profile.city, escapeLike(f.city)));
  if (f.abroad === 'yes') where.push(and(isNotNull(profile.abroadCountry), ne(profile.abroadCountry, '')));
  if (f.abroad === 'no') where.push(or(isNull(profile.abroadCountry), eq(profile.abroadCountry, '')));
  return and(...where);
}

// Only members whose own profile is live can see or contact anyone.
export const liveViewer = (db: Db) =>
  createMiddleware<Env>(async (c, next) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    const [me] = await db.select().from(profile).where(eq(profile.userId, user.id));
    if (me?.status !== 'live') return c.json({ error: 'profile_not_live' }, 403);
    c.set('me', me);
    await next();
  });

// Search, other members' profiles and daily matches.
export function peopleRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', liveViewer(db));

  app.get('/search', async (c) => {
    const parsed = searchFilters.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { offset, ...f } = parsed.data;
    if (ADVANCED_FILTERS.some((k) => f[k] !== undefined && f[k]?.length !== 0)) {
      const { plan } = await planOf(db, c.get('user')!.id);
      if (!hasFeature(plan, 'advanced_filters')) return c.json({ error: 'plan_required', feature: 'advanced_filters' }, 402);
    }
    const rows = await db
      .select()
      .from(profile)
      .where(conditions(c.get('me'), f))
      // Boosted profiles first, then the most recently updated.
      .orderBy(sql`case when ${profile.boostedUntil} > now() then 0 else 1 end`, desc(profile.updatedAt), profile.id)
      .limit(PAGE + 1)
      .offset(offset);
    return c.json({ results: await toPublic(db, rows.slice(0, PAGE)), nextOffset: rows.length > PAGE ? offset + PAGE : null });
  });

  app.get('/profiles/:id', async (c) => {
    const [row] = await db
      .select()
      .from(profile)
      .where(and(eq(profile.id, c.req.param('id')), conditions(c.get('me'), {})));
    if (!row) return c.json({ error: 'not_found' }, 404);
    const me = c.get('me');
    // Incognito members browse without leaving a visit behind.
    if (!me.incognito) {
      await db
        .insert(profileView)
        .values({ viewerProfileId: me.id, profileId: row.id })
        .onConflictDoUpdate({ target: [profileView.viewerProfileId, profileView.profileId], set: { viewedAt: new Date() } });
    }
    return c.json((await toPublic(db, [row]))[0]);
  });

  // Who opened my profile in the last 30 days. Free members see how many; Gold and Platinum see who.
  app.get('/viewers', async (c) => {
    const me = c.get('me');
    const since = new Date(Date.now() - VIEWS_SHOWN_DAYS * 86_400_000);
    const rows = await db
      .select({ p: profile, viewedAt: profileView.viewedAt })
      .from(profileView)
      .innerJoin(profile, eq(profile.id, profileView.viewerProfileId))
      .where(and(eq(profileView.profileId, me.id), gt(profileView.viewedAt, since), eq(profile.status, 'live'), notBlocked(me.id)))
      .orderBy(desc(profileView.viewedAt));
    const { plan } = await planOf(db, c.get('user')!.id);
    if (!hasFeature(plan, 'viewers')) return c.json({ count: rows.length, viewers: [], locked: true });
    const people = await toPublic(db, rows.map((r) => r.p));
    return c.json({ count: rows.length, viewers: people.map((p, i) => ({ ...p, viewedAt: rows[i].viewedAt })), locked: false });
  });

  // The latest day's suggestions for me, dropping any that stopped being live since.
  app.get('/matches', async (c) => {
    const me = c.get('me');
    const [latest] = await db.select({ day: dailyMatch.day }).from(dailyMatch).where(eq(dailyMatch.userId, me.userId!)).orderBy(desc(dailyMatch.day)).limit(1);
    if (!latest) return c.json({ day: null, matches: [] });
    const rows = await db
      .select({ p: profile, reasons: dailyMatch.reasons })
      .from(dailyMatch)
      .innerJoin(profile, eq(profile.id, dailyMatch.profileId))
      .where(and(eq(dailyMatch.userId, me.userId!), eq(dailyMatch.day, latest.day), eq(profile.status, 'live'), notBlocked(me.id)))
      .orderBy(desc(dailyMatch.score));
    const people = await toPublic(db, rows.map((r) => r.p));
    return c.json({ day: latest.day, matches: people.map((p, i) => ({ ...p, reasons: rows[i].reasons })) });
  });

  app.get('/searches', async (c) => {
    const rows = await db
      .select({ id: savedSearch.id, name: savedSearch.name, filters: savedSearch.filters })
      .from(savedSearch)
      .where(eq(savedSearch.userId, c.get('me').userId!))
      .orderBy(desc(savedSearch.createdAt));
    return c.json(rows);
  });

  app.post('/searches', async (c) => {
    const userId = c.get('me').userId!;
    const parsed = savedSearchInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const mine = await db.select({ id: savedSearch.id }).from(savedSearch).where(eq(savedSearch.userId, userId));
    if (mine.length >= MAX_SAVED) return c.json({ error: 'too_many_saved' }, 409);
    const row = { id: crypto.randomUUID(), userId, ...parsed.data };
    await db.insert(savedSearch).values(row);
    return c.json({ id: row.id, name: row.name, filters: row.filters }, 201);
  });

  app.delete('/searches/:id', async (c) => {
    const deleted = await db
      .delete(savedSearch)
      .where(and(eq(savedSearch.id, c.req.param('id')), eq(savedSearch.userId, c.get('me').userId!)))
      .returning({ id: savedSearch.id });
    if (!deleted.length) return c.json({ error: 'not_found' }, 404);
    return c.json({ deleted: true });
  });

  return app;
}
