import type { MatchReason } from '@suba/shared';
import { and, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';

import type { Db } from './db';
import { dailyMatch, profile, subscription } from './db/schema';

export const MATCHES_PER_DAY = 7;
const REPEAT_AFTER_DAYS = 14;

// Today's date in Sri Lanka, as YYYY-MM-DD: the nightly job and the app agree on what "today" is.
export function slDay(at = new Date()) {
  return at.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
}

export function ageOn(birthDate: string, day: string) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = day.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

type P = typeof profile.$inferSelect;

// Score one candidate for one member. Returns null when the pair should never be suggested.
export function score(me: P, them: P, day: string): { score: number; reasons: MatchReason[] } | null {
  if (them.id === me.id || them.gender === me.gender) return null;
  const gap = Math.abs(ageOn(me.birthDate, day) - ageOn(them.birthDate, day));
  if (gap > 8) return null;
  const reasons: MatchReason[] = [];
  if (me.religion === them.religion) reasons.push('same_religion');
  if (me.motherTongue === them.motherTongue) reasons.push('same_language');
  if (me.abroadCountry && them.abroadCountry) reasons.push('both_abroad');
  else if (!me.abroadCountry && !them.abroadCountry && me.city.trim().toLowerCase() === them.city.trim().toLowerCase()) reasons.push('same_city');
  if (gap <= 3) reasons.push('close_age');
  // Every suggestion must say why; a pair with nothing in common is not one.
  if (!reasons.length) return null;
  const weights: Record<MatchReason, number> = { same_religion: 30, same_language: 25, same_city: 15, both_abroad: 15, close_age: 10 };
  return { score: reasons.reduce((s, r) => s + weights[r], 0) + (8 - gap), reasons };
}

// The nightly job: up to MATCHES_PER_DAY suggestions for every live member, skipping anyone suggested in the last two weeks.
// shortcut: scores every pair in memory, fine to a few thousand live profiles; move scoring into SQL before that.
export async function runDailyMatches(db: Db, day = slDay()) {
  // Incognito is a Platinum feature: switch it off for members whose Platinum time ran out.
  await db
    .update(profile)
    .set({ incognito: false })
    .where(
      and(
        eq(profile.incognito, true),
        sql`not exists (select 1 from ${subscription} where ${subscription.userId} = ${profile.userId} and ${subscription.plan} = 'platinum' and ${subscription.endsAt} > now())`,
      ),
    );
  const live = await db
    .select()
    .from(profile)
    .where(and(eq(profile.status, 'live'), isNotNull(profile.userId)));
  const since = new Date(new Date(`${day}T00:00:00Z`).getTime() - REPEAT_AFTER_DAYS * 86_400_000).toISOString().slice(0, 10);
  const recent = await db.select({ userId: dailyMatch.userId, profileId: dailyMatch.profileId }).from(dailyMatch).where(and(gte(dailyMatch.day, since), lt(dailyMatch.day, day)));
  const seen = new Set(recent.map((r) => `${r.userId}:${r.profileId}`));

  // Re-running a day replaces that day's suggestions.
  await db.delete(dailyMatch).where(eq(dailyMatch.day, day));
  const rows: (typeof dailyMatch.$inferInsert)[] = [];
  for (const me of live) {
    const picks = live
      .filter((them) => !them.incognito && !seen.has(`${me.userId}:${them.id}`))
      .map((them) => ({ them, s: score(me, them, day) }))
      .filter((x): x is { them: P; s: NonNullable<ReturnType<typeof score>> } => !!x.s)
      .sort((a, b) => b.s.score - a.s.score)
      .slice(0, MATCHES_PER_DAY);
    for (const { them, s } of picks) rows.push({ userId: me.userId!, profileId: them.id, day, score: s.score, reasons: s.reasons });
  }
  for (let i = 0; i < rows.length; i += 500) await db.insert(dailyMatch).values(rows.slice(i, i + 500));
  return { day, members: live.length, suggestions: rows.length };
}
