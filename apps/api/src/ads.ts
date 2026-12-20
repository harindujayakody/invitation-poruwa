import { savedSearchInput, searchFilters, type SearchFilters } from '@suba/shared';
import { and, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

import type { Db } from './db';
import { adView, block, conversation, profile, profilePrompt, savedSearch, searchHistory, subscription, user } from './db/schema';
import { ageOn, slDay } from './dates';

type P = typeof profile.$inferSelect;
type User = { id: string } | null;
export type Env = { Variables: { user: User; me: P } };

const PAGE = 20;
const MAX_SAVED = 10;

// What anyone may see of an ad: a first name and an age, never the birth date, phone or account ids.
// Guests don't get the last name or contact email; signed-in members do. Caste shows only if its owner chose.
export async function toPublic(db: Db, rows: P[], signedIn: boolean) {
  const ids = rows.map((r) => r.id);
  const prompts = ids.length ? await db.select().from(profilePrompt).where(inArray(profilePrompt.profileId, ids)) : [];
  const userIds = rows.map((r) => r.userId);
  const phones = userIds.length ? await db.select({ id: user.id }).from(user).where(and(inArray(user.id, userIds), isNotNull(user.phoneNumber))) : [];
  const premium = await premiumUsers(db, userIds);
  const today = slDay();
  return rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    lastName: signedIn ? r.lastName : null,
    contactEmail: signedIn ? r.contactEmail : null,
    caste: r.showCaste ? r.caste : null,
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
    // A profile goes live only after a passed ID check. Samples were never checked, so they get no badges.
    badges: r.sample ? [] : phones.some((u) => u.id === r.userId) ? (['phone', 'id'] as const) : (['id'] as const),
    featured: !r.sample && premium.has(r.userId),
    sample: r.sample,
  }));
}

async function premiumUsers(db: Db, userIds: string[]) {
  if (!userIds.length) return new Set<string>();
  const now = new Date();
  const rows = await db
    .select({ userId: subscription.userId })
    .from(subscription)
    .where(and(inArray(subscription.userId, userIds), eq(subscription.plan, 'premium'), lte(subscription.startsAt, now), gt(subscription.endsAt, now)));
  return new Set(rows.map((r) => r.userId));
}

// True when neither profile has blocked the other.
export const notBlocked = (meId: string, other: AnyColumn = profile.id) =>
  sql`not exists (select 1 from ${block} where (${block.blockerId} = ${meId} and ${block.blockedId} = ${other}) or (${block.blockerId} = ${other} and ${block.blockedId} = ${meId}))`;

// An ad is listed while its profile is live and its owner has paid time on Standard or Premium. Samples are listed too.
const paidNow = (plan?: 'premium') =>
  sql`exists (select 1 from ${subscription} where ${subscription.userId} = ${profile.userId} and ${subscription.startsAt} <= now() and ${subscription.endsAt} > now()${plan ? sql` and ${subscription.plan} = ${plan}` : sql``})`;
export const listed = () => and(eq(profile.status, 'live'), or(paidNow(), eq(profile.sample, true)));

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// YYYY-MM-DD of the day someone turned (or turns) `years` old, counted back from `day`.
function yearsBefore(day: string, years: number) {
  const [y, m, d] = day.split('-');
  return `${Number(y) - years}-${m}-${d}`;
}

// Filters on listed ads. A signed-in member never sees their own ad or anyone on either side of a block.
export function conditions(me: P | null, f: Omit<SearchFilters, 'offset'>, signedIn: boolean) {
  const today = slDay();
  const where: (SQL | undefined)[] = [listed()];
  if (me) where.push(ne(profile.id, me.id), notBlocked(me.id));
  if (f.gender) where.push(eq(profile.gender, f.gender));
  if (f.q) {
    const q = `%${escapeLike(f.q)}%`;
    // Guests can search first names; last names are for members.
    where.push(or(ilike(profile.displayName, q), ...(signedIn ? [ilike(profile.lastName, q)] : []), ilike(profile.profession, q), ilike(profile.city, q)));
  }
  if (f.ageMin) where.push(lte(profile.birthDate, yearsBefore(today, f.ageMin)));
  if (f.ageMax) where.push(gt(profile.birthDate, yearsBefore(today, f.ageMax + 1)));
  if (f.religion?.length) where.push(inArray(profile.religion, f.religion));
  if (f.motherTongue?.length) where.push(inArray(profile.motherTongue, f.motherTongue));
  if (f.maritalStatus?.length) where.push(inArray(profile.maritalStatus, f.maritalStatus));
  if (f.caste?.length) where.push(eq(profile.showCaste, true), inArray(profile.caste, f.caste));
  if (f.city) where.push(ilike(profile.city, escapeLike(f.city)));
  if (f.abroad === 'yes') where.push(and(isNotNull(profile.abroadCountry), ne(profile.abroadCountry, '')));
  if (f.abroad === 'no') where.push(or(isNull(profile.abroadCountry), eq(profile.abroadCountry, '')));
  return and(...where);
}

const ownProfile = async (db: Db, u: User) => (u ? ((await db.select().from(profile).where(eq(profile.userId, u.id)))[0] ?? null) : null);

// Members whose own profile is approved (live) can message; it needn't be listed.
export const liveViewer = (db: Db) =>
  createMiddleware<Env>(async (c, next) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'unauthorized' }, 401);
    const me = await ownProfile(db, user);
    if (me?.status !== 'live') return c.json({ error: 'profile_not_live' }, 403);
    c.set('me', me);
    await next();
  });

// Browsing is open to everyone; signing in shows names and emails.
export function adRoutes(db: Db) {
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    const parsed = searchFilters.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { offset, ...f } = parsed.data;
    const u = c.get('user');
    if (u && offset === 0) await remember(db, u.id, f);
    const rows = await db
      .select()
      .from(profile)
      .where(conditions(await ownProfile(db, u), f, !!u))
      // Premium ads first, then the most recently updated.
      .orderBy(sql`case when ${paidNow('premium')} then 0 else 1 end`, desc(profile.updatedAt), profile.id)
      .limit(PAGE + 1)
      .offset(offset);
    return c.json({ results: await toPublic(db, rows.slice(0, PAGE), !!u), nextOffset: rows.length > PAGE ? offset + PAGE : null });
  });

  // One ad. Someone I'm chatting with stays visible to me even when their ad isn't listed.
  app.get('/:id', async (c) => {
    const u = c.get('user');
    const me = await ownProfile(db, u);
    const id = c.req.param('id');
    const chatting = me
      ? sql`exists (select 1 from ${conversation} where (${conversation.profileA} = ${me.id} and ${conversation.profileB} = ${profile.id}) or (${conversation.profileB} = ${me.id} and ${conversation.profileA} = ${profile.id}))`
      : sql`false`;
    const [row] = await db
      .select()
      .from(profile)
      .where(and(eq(profile.id, id), or(conditions(me, {}, !!u), and(eq(profile.status, 'live'), chatting, notBlocked(me?.id ?? '')))));
    if (!row) return c.json({ error: 'not_found' }, 404);
    if (u && row.id !== me?.id) await db.insert(adView).values({ userId: u.id, profileId: row.id, day: slDay() }).onConflictDoNothing();
    return c.json((await toPublic(db, [row], !!u))[0]);
  });

  return app;
}

const HISTORY = 20;

// Keeps a member's newest searches for suggestions: only real filters, and not the same one twice in a row.
async function remember(db: Db, userId: string, f: Omit<SearchFilters, 'offset'>) {
  const { gender, q, ...rest } = f;
  const filters = Object.fromEntries(Object.entries({ q, ...rest }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
  if (!Object.keys(filters).length) return;
  const [last] = await db.select({ filters: searchHistory.filters }).from(searchHistory).where(eq(searchHistory.userId, userId)).orderBy(desc(searchHistory.createdAt)).limit(1);
  if (JSON.stringify(last?.filters) === JSON.stringify({ gender, ...filters })) return;
  await db.insert(searchHistory).values({ id: crypto.randomUUID(), userId, filters: { gender, ...filters } });
  const old = await db.select({ id: searchHistory.id }).from(searchHistory).where(eq(searchHistory.userId, userId)).orderBy(desc(searchHistory.createdAt)).offset(HISTORY);
  if (old.length) await db.delete(searchHistory).where(inArray(searchHistory.id, old.map((o) => o.id)));
}

// Saved searches belong to the signed-in account; no profile needed.
export function savedSearchRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', async (c, next) => (c.get('user') ? next() : c.json({ error: 'unauthorized' }, 401)));

  app.get('/', async (c) => {
    const rows = await db
      .select({ id: savedSearch.id, name: savedSearch.name, filters: savedSearch.filters })
      .from(savedSearch)
      .where(eq(savedSearch.userId, c.get('user')!.id))
      .orderBy(desc(savedSearch.createdAt));
    return c.json(rows);
  });

  app.post('/', async (c) => {
    const userId = c.get('user')!.id;
    const parsed = savedSearchInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const mine = await db.select({ id: savedSearch.id }).from(savedSearch).where(eq(savedSearch.userId, userId));
    if (mine.length >= MAX_SAVED) return c.json({ error: 'too_many_saved' }, 409);
    const row = { id: crypto.randomUUID(), userId, ...parsed.data };
    await db.insert(savedSearch).values(row);
    return c.json({ id: row.id, name: row.name, filters: row.filters }, 201);
  });

  app.delete('/:id', async (c) => {
    const deleted = await db
      .delete(savedSearch)
      .where(and(eq(savedSearch.id, c.req.param('id')), eq(savedSearch.userId, c.get('user')!.id)))
      .returning({ id: savedSearch.id });
    if (!deleted.length) return c.json({ error: 'not_found' }, 404);
    return c.json({ deleted: true });
  });

  return app;
}
