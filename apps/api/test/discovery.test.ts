import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { adView, profile, pushToken, searchHistory, suggestion } from '../src/db/schema';
import { setPushSender } from '../src/push';
import { addSamples, removeSamples, sampleCount } from '../src/samples';
import { runSuggestions, score, suggestFor } from '../src/suggestions';
import { makeApp } from './helpers';

const pushes: { to: string; title: string; data: { url: string } }[] = [];
setPushSender(async (m) => {
  pushes.push(...(m as typeof pushes));
  return { data: m.map(() => ({ status: 'ok' })) };
});

let t: Awaited<ReturnType<typeof makeApp>>;
let kasun: Awaited<ReturnType<typeof t.member>>, amaya: typeof kasun, nimali: typeof kasun;
beforeAll(async () => {
  t = await makeApp();
  kasun = await t.member('+94776000001', { displayName: 'Kasun', lastName: 'Perera' });
  amaya = await t.member('+94776000002', { displayName: 'Amaya', lastName: 'Silva', gender: 'woman', city: 'Colombo', religion: 'catholic', caste: 'karava', showCaste: true }, { plan: 'standard' });
  nimali = await t.member('+94776000003', { displayName: 'Nimali', lastName: 'Fernando', gender: 'woman', city: 'Kandy', caste: 'govigama', showCaste: false }, { plan: 'standard' });
});

const ids = (r: { results: { id: string }[] }) => r.results.map((p) => p.id);

describe('names and caste', () => {
  it('shows last names to members only', async () => {
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).body).toMatchObject({ displayName: 'Amaya', lastName: null });
    expect((await t.json('GET', `/api/ads/${amaya.id}`, kasun.c)).body).toMatchObject({ displayName: 'Amaya', lastName: 'Silva' });
    // Guests can't search by last name.
    expect(ids((await t.json('GET', '/api/ads?q=Silva')).body)).toEqual([]);
    expect(ids((await t.json('GET', '/api/ads?q=Silva', kasun.c)).body)).toEqual([amaya.id]);
  });

  it('shows caste only when its owner chose to, and the filter matches only those', async () => {
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).body.caste).toBe('karava');
    expect((await t.json('GET', `/api/ads/${nimali.id}`)).body.caste).toBeNull();
    expect(ids((await t.json('GET', '/api/ads?caste=karava,govigama')).body)).toEqual([amaya.id]);
    expect((await t.json('GET', '/api/ads?caste=royal')).status).toBe(400);
  });
});

describe('samples', () => {
  it('are listed without a plan, marked, unverified, cannot be messaged, and go away in one step', async () => {
    expect(await addSamples(t.db)).toBe(30);
    expect(await addSamples(t.db)).toBe(30); // running it twice doesn't double them
    expect(await sampleCount(t.db)).toBe(30);
    const { body } = await t.json('GET', '/api/ads?gender=woman&q=Tharushi');
    expect(body.results[0]).toMatchObject({ displayName: 'Tharushi', sample: true, badges: [], featured: false });
    expect((await t.json('POST', '/api/chats', kasun.c, { profileId: body.results[0].id })).body).toEqual({ error: 'sample_profile' });
    expect(await removeSamples(t.db)).toBe(30);
    expect(ids((await t.json('GET', '/api/ads?q=Tharushi')).body)).toEqual([]);
  });
});

describe('activity', () => {
  it('records ads I open and my searches, keeps the newest 20, and exports only mine', async () => {
    await t.json('GET', `/api/ads/${amaya.id}`, kasun.c);
    await t.json('GET', `/api/ads/${amaya.id}`, kasun.c); // once a day
    expect(await t.db.select().from(adView).where(eq(adView.userId, kasun.userId))).toHaveLength(1);

    await t.json('GET', '/api/ads?gender=woman', kasun.c); // no filters: not kept
    await t.json('GET', '/api/ads?gender=woman&religion=catholic', kasun.c);
    await t.json('GET', '/api/ads?gender=woman&religion=catholic', kasun.c); // same again: not kept twice
    // Two: this one and the name search from the first test.
    expect(await t.db.select().from(searchHistory).where(eq(searchHistory.userId, kasun.userId))).toHaveLength(2);
    for (let i = 0; i < 25; i++) await t.json('GET', `/api/ads?gender=woman&ageMin=${20 + i}`, kasun.c);
    expect(await t.db.select().from(searchHistory).where(eq(searchHistory.userId, kasun.userId))).toHaveLength(20);

    const exported = (await t.json('GET', '/api/me/export', kasun.c)).body;
    expect(exported.adsViewed).toHaveLength(1);
    expect(exported.searchHistory).toHaveLength(20);
    expect((await t.json('GET', '/api/me/export', amaya.c)).body).toMatchObject({ adsViewed: [], searchHistory: [] });
  });
});

describe('push', () => {
  it('stores my phone tokens, which nobody else can remove, and pushes new messages once per burst', async () => {
    expect((await t.json('PUT', '/api/push-tokens', undefined, { token: 'ExponentPushToken[amaya-phone]', platform: 'android' })).status).toBe(401);
    expect((await t.json('PUT', '/api/push-tokens', amaya.c, { token: 'ExponentPushToken[amaya-phone]', platform: 'android' })).status).toBe(200);
    await t.json('DELETE', '/api/push-tokens', kasun.c, { token: 'ExponentPushToken[amaya-phone]' });
    expect(await t.db.select().from(pushToken).where(eq(pushToken.userId, amaya.userId))).toHaveLength(1);

    pushes.length = 0;
    const { body: chat } = await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id });
    await t.json('POST', `/api/chats/${chat.id}/messages`, kasun.c, { body: 'Hello Amaya' });
    await t.json('POST', `/api/chats/${chat.id}/messages`, kasun.c, { body: 'Are you there?' });
    expect(pushes).toEqual([expect.objectContaining({ to: 'ExponentPushToken[amaya-phone]', title: 'Kasun', data: { url: `/chat/${chat.id}` } })]);
    // The message text never goes into the push.
    expect(JSON.stringify(pushes)).not.toContain('Hello Amaya');
  });
});

describe('suggestions', () => {
  const ad = (over: Partial<typeof profile.$inferSelect>) =>
    ({ id: 'x', gender: 'woman', birthDate: '1996-01-01', religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', city: 'Kandy', profession: 'Teacher', caste: null, showCaste: false, displayName: 'X', createdAt: new Date(0), ...over }) as typeof profile.$inferSelect;

  it('scores ads that fit my searches and the ads I open above those that do not', () => {
    const searches = [{ religion: ['catholic' as const], city: 'Colombo' }];
    const fits = score(ad({ religion: 'catholic', city: 'Colombo' }), '2026-12-20', searches, [], 0);
    const misses = score(ad({ religion: 'hindu', city: 'Jaffna' }), '2026-12-20', searches, [], 0);
    expect(fits).toBeGreaterThan(misses);
    const viewed = [ad({ city: 'Galle', profession: 'Doctor' })];
    expect(score(ad({ city: 'Galle', profession: 'Doctor' }), '2026-12-20', [], viewed, 0)).toBeGreaterThan(score(ad({ city: 'Jaffna', profession: 'Chef' }), '2026-12-20', [], viewed, 0));
  });

  it('picks at most 2 a day from my activity, never repeats, skips quiet members, and pushes once', async () => {
    const day = '2026-12-21';
    const ruwan = await t.member('+94776000004', { displayName: 'Ruwan' });
    expect(await suggestFor(t.db, ruwan.userId, day)).toEqual([]); // no activity: nothing

    for (const [i, city] of ['Colombo', 'Colombo', 'Galle'].entries())
      await t.member(`+9477600010${i}`, { displayName: `Woman${i}`, gender: 'woman', city, religion: 'catholic' }, { plan: 'standard' });
    await t.json('GET', '/api/ads?gender=woman&religion=catholic&city=Colombo', ruwan.c);

    pushes.length = 0;
    await t.json('PUT', '/api/push-tokens', ruwan.c, { token: 'ExponentPushToken[ruwan-phone]', platform: 'ios' });
    const result = await runSuggestions(t.db, day);
    expect(result.members).toBeGreaterThanOrEqual(1);
    const mine = await t.db.select().from(suggestion).where(eq(suggestion.userId, ruwan.userId));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(2);
    expect(pushes.filter((p) => p.to === 'ExponentPushToken[ruwan-phone]')).toHaveLength(1);

    // The same day again adds nothing; the next day never repeats an ad.
    expect(await suggestFor(t.db, ruwan.userId, day)).toEqual([]);
    const next = await suggestFor(t.db, ruwan.userId, '2026-12-22');
    expect(next.filter((p) => mine.some((m) => m.profileId === p.id))).toEqual([]);
  });

  it('shows me only my own suggestions', async () => {
    expect((await t.json('GET', '/api/suggestions')).status).toBe(401);
    const theirs = await t.db.select().from(suggestion);
    expect(theirs.length).toBeGreaterThan(0);
    expect((await t.json('GET', '/api/suggestions', amaya.c)).body).toEqual([]);
  });
});
