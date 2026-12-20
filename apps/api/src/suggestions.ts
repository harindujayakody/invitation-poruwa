import type { SearchFilters } from '@suba/shared';
import { and, count, desc, eq, gte, inArray, ne, notExists, sql } from 'drizzle-orm';
import { Hono } from 'hono';

import { listed, notBlocked, toPublic } from './ads';
import { ageOn, slDay } from './dates';
import type { Db } from './db';
import { adView, conversation, profile, searchHistory, suggestion } from './db/schema';
import { push } from './push';

type P = typeof profile.$inferSelect;
type Search = Omit<SearchFilters, 'offset'>;

// At most this many a day, and only when the member's own activity points to them: quiet beats spammy.
export const PER_DAY = 2;
const MIN_SCORE = 1;

const lower = (s: string | null) => s?.trim().toLowerCase() ?? '';

// How well one search describes an ad: the share of its filters the ad meets.
function searchFit(s: Search, c: P, age: number) {
  const checks: boolean[] = [];
  if (s.religion?.length) checks.push(s.religion.includes(c.religion));
  if (s.motherTongue?.length) checks.push(s.motherTongue.includes(c.motherTongue));
  if (s.maritalStatus?.length) checks.push(s.maritalStatus.includes(c.maritalStatus));
  if (s.caste?.length) checks.push(c.showCaste && !!c.caste && s.caste.includes(c.caste));
  if (s.city) checks.push(lower(s.city) === lower(c.city));
  if (s.ageMin) checks.push(age >= s.ageMin);
  if (s.ageMax) checks.push(age <= s.ageMax);
  if (s.q) checks.push([c.profession, c.city, c.displayName].some((v) => lower(v).includes(lower(s.q!))));
  return checks.length ? checks.filter(Boolean).length / checks.length : 0;
}

const traits = (p: P, age: number) => [`r:${p.religion}`, `t:${p.motherTongue}`, `m:${p.maritalStatus}`, `c:${lower(p.city)}`, `p:${lower(p.profession)}`, `a:${Math.floor(age / 5)}`];

/**
 * Scores an ad for one member from what they did, with no outside data:
 * - recent searches (newest count most): up to 3 points for an ad that fits them;
 * - ads they opened: up to 2 points for sharing religion, language, city, job, marital status and age band with them;
 * - a little for ads others are opening this week, and for new ads.
 */
export function score(c: P, today: string, searches: Search[], viewed: P[], weeklyViews: number) {
  const age = ageOn(c.birthDate, today);
  let s = 0;
  searches.forEach((q, i) => (s += 3 * 0.85 ** i * searchFit(q, c, age)));
  if (searches.length) s /= Math.min(searches.length, 3);
  if (viewed.length) {
    const counts = new Map<string, number>();
    for (const v of viewed) for (const t of traits(v, ageOn(v.birthDate, today))) counts.set(t, (counts.get(t) ?? 0) + 1);
    const mine = traits(c, age).filter((t) => !t.endsWith(':'));
    s += (2 * mine.reduce((n, t) => n + (counts.get(t) ?? 0) / viewed.length, 0)) / mine.length;
  }
  s += 0.5 * Math.min(weeklyViews, 20) / 20;
  if (Date.now() - c.createdAt.getTime() < 7 * 86_400_000) s += 0.3;
  return s;
}

// Picks today's suggestions for one member and stores them. Returns the picked ads (none when nothing fits well).
export async function suggestFor(db: Db, userId: string, today = slDay()) {
  const done = await db.select({ id: suggestion.profileId }).from(suggestion).where(and(eq(suggestion.userId, userId), eq(suggestion.day, today)));
  if (done.length) return [];
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [me] = await db.select().from(profile).where(eq(profile.userId, userId));
  const searches = (await db.select({ f: searchHistory.filters }).from(searchHistory).where(and(eq(searchHistory.userId, userId), gte(searchHistory.createdAt, since))).orderBy(desc(searchHistory.createdAt)).limit(10)).map((r) => r.f as Search);
  const viewed = (
    await db.select({ p: profile }).from(adView).innerJoin(profile, eq(profile.id, adView.profileId)).where(and(eq(adView.userId, userId), gte(adView.day, slDay(since))))
  ).map((r) => r.p);
  if (!searches.length && !viewed.length) return [];

  // The gender they're looking for: the opposite of their own, else what they search and open most.
  const votes = [...searches.map((s) => s.gender), ...viewed.map((v) => v.gender)].filter(Boolean);
  const gender = me ? (me.gender === 'man' ? 'woman' : 'man') : votes.sort((a, b) => votes.filter((v) => v === b).length - votes.filter((v) => v === a).length)[0];
  if (!gender) return [];

  const already = (col: typeof profile.id) => [
    notExists(db.select().from(suggestion).where(and(eq(suggestion.userId, userId), eq(suggestion.profileId, col)))),
    notExists(db.select().from(adView).where(and(eq(adView.userId, userId), eq(adView.profileId, col)))),
    ...(me
      ? [notBlocked(me.id), ne(profile.id, me.id), sql`not exists (select 1 from ${conversation} where (${conversation.profileA} = ${me.id} and ${conversation.profileB} = ${col}) or (${conversation.profileB} = ${me.id} and ${conversation.profileA} = ${col}))`]
      : []),
  ];
  const candidates = await db
    .select()
    .from(profile)
    .where(and(listed(), eq(profile.sample, false), eq(profile.gender, gender), ne(profile.userId, userId), ...already(profile.id)))
    .orderBy(desc(profile.updatedAt))
    .limit(500);
  if (!candidates.length) return [];
  const weekly = await db
    .select({ id: adView.profileId, n: count() })
    .from(adView)
    .where(and(inArray(adView.profileId, candidates.map((c) => c.id)), gte(adView.day, slDay(new Date(Date.now() - 7 * 86_400_000)))))
    .groupBy(adView.profileId);
  const picked = candidates
    .map((c) => ({ c, s: score(c, today, searches, viewed, weekly.find((w) => w.id === c.id)?.n ?? 0) }))
    .filter((x) => x.s >= MIN_SCORE)
    .sort((a, b) => b.s - a.s)
    .slice(0, PER_DAY)
    .map((x) => x.c);
  if (picked.length) await db.insert(suggestion).values(picked.map((p) => ({ userId, profileId: p.id, day: today }))).onConflictDoNothing();
  return picked;
}

// Daily job: suggestions for everyone active in the last 30 days, with one quiet push each.
export async function runSuggestions(db: Db, today = slDay()) {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const active = new Set([
    ...(await db.selectDistinct({ id: searchHistory.userId }).from(searchHistory).where(gte(searchHistory.createdAt, since))).map((r) => r.id),
    ...(await db.selectDistinct({ id: adView.userId }).from(adView).where(gte(adView.day, slDay(since)))).map((r) => r.id),
  ]);
  let members = 0;
  let ads = 0;
  for (const userId of active) {
    const picked = await suggestFor(db, userId, today);
    if (!picked.length) continue;
    members++;
    ads += picked.length;
    const [first] = picked;
    await push(db, [userId], {
      title: picked.length > 1 ? `${picked.length} proposals picked for you` : 'A proposal picked for you',
      body: `${first.displayName}, ${ageOn(first.birthDate, today)}${first.profession ? ` · ${first.profession}` : ''} · ${first.city}${picked.length > 1 ? ' and 1 more' : ''}`,
      url: picked.length > 1 ? '/' : `/profile/${first.id}`,
    });
  }
  return { members, ads };
}

// Today's suggestions for the signed-in member, while they're still listed.
export function suggestionRoutes(db: Db) {
  const app = new Hono<{ Variables: { user: { id: string } | null } }>();
  app.get('/', async (c) => {
    const u = c.get('user');
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    const rows = await db
      .select({ p: profile })
      .from(suggestion)
      .innerJoin(profile, eq(profile.id, suggestion.profileId))
      .where(and(eq(suggestion.userId, u.id), eq(suggestion.day, slDay()), listed()));
    return c.json(await toPublic(db, rows.map((r) => r.p), true));
  });
  return app;
}
