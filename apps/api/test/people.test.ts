import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { profile, user } from '../src/db/schema';
import { runDailyMatches, score, slDay } from '../src/matching';
import { grant } from '../src/billing';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const yearsAgo = (n: number) => `${Number(slDay().slice(0, 4)) - n}${slDay().slice(4)}`;
const base = { religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [] };

// Signs in and makes a profile; status set straight in the database, as moderation is tested elsewhere.
async function member(phone: string, p: Record<string, unknown>, status: 'live' | 'draft' = 'live') {
  const c = await t.signIn(phone);
  expect((await t.call('PUT', '/api/profiles/me', { ...base, ...p }, c)).status).toBe(201);
  const [u] = await t.db.select().from(user).where(eq(user.phoneNumber, phone));
  await t.db.update(profile).set({ status }).where(eq(profile.userId, u.id));
  return c;
}

let kasun: string, nimal: string, amaya: string, priya: string;
beforeAll(async () => {
  kasun = await member('+94773000001', { displayName: 'Kasun', gender: 'man', birthDate: yearsAgo(30), city: 'Kandy', profession: 'Teacher' });
  nimal = await member('+94773000002', { displayName: 'Nimal', gender: 'man', birthDate: yearsAgo(29), city: 'Colombo' });
  amaya = await member('+94773000003', { displayName: 'Amaya', gender: 'woman', birthDate: yearsAgo(28), city: 'Kandy', profession: 'Doctor' });
  priya = await member('+94773000004', { displayName: 'Priya', gender: 'woman', birthDate: yearsAgo(40), city: 'Jaffna', religion: 'hindu', motherTongue: 'tamil', abroadCountry: 'Canada' });
  await member('+94773000005', { displayName: 'Dilini', gender: 'woman', birthDate: yearsAgo(27), city: 'Kandy' }, 'draft');
});

const search = async (c: string, qs = '') => (await t.call('GET', `/api/people/search${qs}`, undefined, c)).json();
const names = (r: { results: { displayName: string }[] }) => r.results.map((p) => p.displayName).sort();

describe('search', () => {
  it('shows only live profiles, never my own or my own gender, without private fields', async () => {
    const r = await search(kasun);
    expect(names(r)).toEqual(['Amaya', 'Priya']);
    const amayaCard = r.results.find((p: { displayName: string }) => p.displayName === 'Amaya');
    expect(amayaCard).toMatchObject({ age: 28, badges: ['phone', 'id'] });
    for (const key of ['birthDate', 'subjectPhone', 'userId', 'createdBy']) expect(amayaCard).not.toHaveProperty(key);
  });

  it('filters by age, religion, language, city, abroad and text', async () => {
    const [k] = await t.db.select().from(user).where(eq(user.phoneNumber, '+94773000001'));
    await grant(t.db, { userId: k.id, plan: 'gold', months: 1, source: 'payhere', externalId: 'people-test' });
    expect(names(await search(kasun, '?ageMax=35'))).toEqual(['Amaya']);
    expect(names(await search(kasun, '?ageMin=40&ageMax=40'))).toEqual(['Priya']);
    expect(names(await search(kasun, '?religion=hindu,christian'))).toEqual(['Priya']);
    expect(names(await search(kasun, '?motherTongue=sinhala'))).toEqual(['Amaya']);
    expect(names(await search(kasun, '?city=kandy'))).toEqual(['Amaya']);
    expect(names(await search(kasun, '?abroad=yes'))).toEqual(['Priya']);
    expect(names(await search(kasun, '?q=doc'))).toEqual(['Amaya']);
    expect(names(await search(kasun, '?q=%25'))).toEqual([]);
    expect((await t.call('GET', '/api/people/search?religion=jedi', undefined, kasun)).status).toBe(400);
  });

  it('is closed to members without a live profile', async () => {
    const draft = await t.signIn('+94773000005');
    expect((await t.call('GET', '/api/people/search', undefined, draft)).status).toBe(403);
    expect((await t.call('GET', '/api/people/search')).status).toBe(401);
  });

  it('opens a live profile but not a draft or my own', async () => {
    const { results } = await search(kasun, '?q=Amaya');
    expect((await t.call('GET', `/api/people/profiles/${results[0].id}`, undefined, kasun)).status).toBe(200);
    const [draft] = await t.db.select().from(profile).where(eq(profile.displayName, 'Dilini'));
    expect((await t.call('GET', `/api/people/profiles/${draft.id}`, undefined, kasun)).status).toBe(404);
    const [own] = await t.db.select().from(profile).where(eq(profile.displayName, 'Kasun'));
    expect((await t.call('GET', `/api/people/profiles/${own.id}`, undefined, kasun)).status).toBe(404);
  });
});

describe('saved searches', () => {
  it("saves, lists and deletes mine, and never shows user A's to user B", async () => {
    const res = await t.call('POST', '/api/people/searches', { name: 'Kandy', filters: { city: 'Kandy', religion: ['buddhist'] } }, kasun);
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect(await (await t.call('GET', '/api/people/searches', undefined, kasun)).json()).toEqual([{ id, name: 'Kandy', filters: { city: 'Kandy', religion: ['buddhist'] } }]);
    expect(await (await t.call('GET', '/api/people/searches', undefined, nimal)).json()).toEqual([]);
    expect((await t.call('DELETE', `/api/people/searches/${id}`, undefined, nimal)).status).toBe(404);
    expect((await t.call('DELETE', `/api/people/searches/${id}`, undefined, kasun)).status).toBe(200);
  });

  it('caps saved searches at 10', async () => {
    for (let i = 0; i < 10; i++) expect((await t.call('POST', '/api/people/searches', { name: `s${i}`, filters: {} }, nimal)).status).toBe(201);
    expect((await t.call('POST', '/api/people/searches', { name: 'one more', filters: {} }, nimal)).status).toBe(409);
  });
});

describe('daily matches', () => {
  it('suggests live members with reasons, only to the member they are for', async () => {
    expect(await (await t.call('GET', '/api/people/matches', undefined, kasun)).json()).toEqual({ day: null, matches: [] });
    const day = slDay();
    expect(await runDailyMatches(t.db, day)).toMatchObject({ members: 4 });

    const k = await (await t.call('GET', '/api/people/matches', undefined, kasun)).json();
    expect(k.day).toBe(day);
    // Priya is 10 years older: outside the age window. Dilini is a draft.
    expect(k.matches.map((m: { displayName: string }) => m.displayName)).toEqual(['Amaya']);
    expect(k.matches[0].reasons).toEqual(['same_religion', 'same_language', 'same_city', 'close_age']);

    const a = await (await t.call('GET', '/api/people/matches', undefined, amaya)).json();
    expect(a.matches.map((m: { displayName: string }) => m.displayName).sort()).toEqual(['Kasun', 'Nimal']);
    expect((await (await t.call('GET', '/api/people/matches', undefined, priya)).json()).matches).toEqual([]);
  });

  it('never suggests a pair with nothing in common', () => {
    const day = '2026-12-20';
    const p = { id: 'a', gender: 'man', birthDate: '1990-01-01', religion: 'buddhist', motherTongue: 'sinhala', city: 'Kandy', abroadCountry: null };
    const q = { ...p, id: 'b', gender: 'woman', birthDate: '1985-01-01', religion: 'hindu', motherTongue: 'tamil', city: 'Jaffna' };
    expect(score(p as never, q as never, day)).toBeNull();
    expect(score(p as never, { ...q, birthDate: '1989-01-01' } as never, day)).toMatchObject({ reasons: ['close_age'] });
  });

  it('re-running a day replaces it, and does not repeat a pair within two weeks', async () => {
    const day = slDay();
    const first = await runDailyMatches(t.db, day);
    const again = await runDailyMatches(t.db, day);
    expect(again.suggestions).toBe(first.suggestions);
    const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    expect(await runDailyMatches(t.db, next)).toMatchObject({ suggestions: 0 });
  });
});
