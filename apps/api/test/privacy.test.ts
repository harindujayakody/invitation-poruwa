import { CONSENT_VERSION } from '@suba/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { savedSearch } from '../src/db/schema';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const base = { religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [], city: 'Kandy', birthDate: '1996-01-01', gender: 'man' };
const json = async (method: string, path: string, c: string, body?: unknown) => {
  const r = await t.call(method, path, body, c);
  return { status: r.status, body: await r.json() };
};

describe('consent', () => {
  it('blocks saving a profile until the member agrees', async () => {
    const c = await t.signIn('+94776000001', false);
    expect((await json('GET', '/api/me', c)).body.consent).toBeNull();
    expect((await json('PUT', '/api/profiles/me', c, { ...base, displayName: 'Nuwan' })).body.error).toBe('consent_required');
    expect((await json('POST', '/api/profiles/managed', c, { ...base, displayName: 'Son', relation: 'son' })).status).toBe(409);

    expect((await json('POST', '/api/me/consent', c, { version: CONSENT_VERSION + 1 })).status).toBe(400);
    expect((await json('POST', '/api/me/consent', c, { version: CONSENT_VERSION })).status).toBe(200);
    expect((await json('GET', '/api/me', c)).body.consent).toBe(CONSENT_VERSION);
    expect((await json('PUT', '/api/profiles/me', c, { ...base, displayName: 'Nuwan' })).status).toBe(201);
  });
});

describe('data export', () => {
  it('returns my own data and nobody else’s', async () => {
    const a = await t.signIn('+94776000002');
    const b = await t.signIn('+94776000003');
    await json('PUT', '/api/profiles/me', a, { ...base, displayName: 'Ruwan' });
    await json('PUT', '/api/profiles/me', b, { ...base, displayName: 'Dilani', gender: 'woman' });
    const mine0 = (await json('GET', '/api/me', a)).body;
    await t.db.insert(savedSearch).values({ id: 's1', userId: mine0.id, name: 'Kandy', filters: { city: 'Kandy' } });

    const mine = (await json('GET', '/api/me/export', a)).body;
    expect(mine.account.phoneNumber).toBe('+94776000002');
    expect(mine.consent.version).toBe(CONSENT_VERSION);
    expect(mine.profiles.map((p: { displayName: string }) => p.displayName)).toEqual(['Ruwan']);
    expect(mine.savedSearches).toHaveLength(1);

    const theirs = (await json('GET', '/api/me/export', b)).body;
    expect(theirs.profiles.map((p: { displayName: string }) => p.displayName)).toEqual(['Dilani']);
    expect(theirs.savedSearches).toHaveLength(0);
    expect((await t.call('GET', '/api/me/export')).status).toBe(401);
  });
});
