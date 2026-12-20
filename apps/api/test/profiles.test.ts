import { beforeAll, describe, expect, it } from 'vitest';

import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const base = {
  displayName: 'Kavindu',
  gender: 'man',
  birthDate: '1996-04-12',
  city: 'Kandy',
  religion: 'buddhist',
  motherTongue: 'sinhala',
  maritalStatus: 'never_married',
  profession: 'Civil engineer',
  contactEmail: 'kavindu@example.com',
  prompts: [{ prompt: 'perfect_sunday', answer: 'An early ride to Hanthana.' }],
};

describe('own profile', () => {
  it('creates, reads back and updates my profile', async () => {
    const a = await t.signIn('+94771000001');
    const created = await t.call('PUT', '/api/profiles/me', base, a);
    expect(created.status).toBe(201);
    const me = await (await t.call('GET', '/api/profiles/me', undefined, a)).json();
    expect(me.profile).toMatchObject({ displayName: 'Kavindu', status: 'draft', prompts: [{ prompt: 'perfect_sunday' }] });

    const updated = await t.call('PUT', '/api/profiles/me', { ...base, city: 'Colombo', prompts: [] }, a);
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ city: 'Colombo', prompts: [] });
  });

  it('refuses under-18s and bad input', async () => {
    const a = await t.signIn('+94771000002');
    expect((await t.call('PUT', '/api/profiles/me', { ...base, birthDate: '2015-01-01' }, a)).status).toBe(400);
    expect((await t.call('PUT', '/api/profiles/me', { ...base, gender: 'x' }, a)).status).toBe(400);
    expect((await t.call('PUT', '/api/profiles/me', { ...base, contactEmail: 'not-an-email' }, a)).status).toBe(400);
  });

  it("never shows user A's profile to user B", async () => {
    const a = await t.signIn('+94771000003');
    await t.call('PUT', '/api/profiles/me', base, a);
    const b = await t.signIn('+94771000004');
    const seen = await (await t.call('GET', '/api/profiles/me', undefined, b)).json();
    expect(seen).toEqual({ profile: null, review: null, kyc: null });
  });

  it('needs a session', async () => {
    expect((await t.call('GET', '/api/profiles/me')).status).toBe(401);
  });

  it('submits once for review, and edits after that go back to review', async () => {
    const a = await t.signIn('+94771000005');
    await t.call('PUT', '/api/profiles/me', base, a);
    expect((await t.call('POST', '/api/profiles/me/submit', undefined, a)).status).toBe(200);
    expect((await t.call('POST', '/api/profiles/me/submit', undefined, a)).status).toBe(409);
    expect(await (await t.call('PUT', '/api/profiles/me', base, a)).json()).toMatchObject({ status: 'in_review' });
  });
});
