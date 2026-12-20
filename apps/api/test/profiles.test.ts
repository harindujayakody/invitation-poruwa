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
  prompts: [{ prompt: 'perfect_sunday', answer: 'An early ride to Hanthana.' }],
};

describe('own profile', () => {
  it('creates, reads back and updates my profile', async () => {
    const a = await t.signIn('+94771000001');
    const created = await t.call('PUT', '/api/profiles/me', base, a);
    expect(created.status).toBe(201);
    const me = await (await t.call('GET', '/api/profiles/me', undefined, a)).json();
    expect(me.profile).toMatchObject({ displayName: 'Kavindu', status: 'draft', prompts: [{ prompt: 'perfect_sunday' }] });
    expect(me.profile.confirmedAt).toBeTruthy();

    const updated = await t.call('PUT', '/api/profiles/me', { ...base, city: 'Colombo', prompts: [] }, a);
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ city: 'Colombo', prompts: [] });
  });

  it('refuses under-18s and bad input', async () => {
    const a = await t.signIn('+94771000002');
    expect((await t.call('PUT', '/api/profiles/me', { ...base, birthDate: '2015-01-01' }, a)).status).toBe(400);
    expect((await t.call('PUT', '/api/profiles/me', { ...base, gender: 'x' }, a)).status).toBe(400);
  });

  it("never shows user A's profile to user B", async () => {
    const a = await t.signIn('+94771000003');
    await t.call('PUT', '/api/profiles/me', base, a);
    const b = await t.signIn('+94771000004');
    const seen = await (await t.call('GET', '/api/profiles/me', undefined, b)).json();
    expect(seen).toEqual({ profile: null, pending: null, review: null, kyc: null });
    expect(await (await t.call('GET', '/api/profiles/managed', undefined, b)).json()).toEqual([]);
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

describe('family mode', () => {
  it('stays hidden until the person confirms it, then becomes theirs', async () => {
    const amma = await t.signIn('+94772000001');
    const made = await t.call('POST', '/api/profiles/managed', { ...base, displayName: 'Nethmi', gender: 'woman', subjectPhone: '+94772000002' }, amma);
    expect(made.status).toBe(201);
    const { id } = await made.json();
    expect(await (await t.call('GET', '/api/profiles/managed', undefined, amma)).json()).toHaveLength(1);

    // Someone else can't confirm it.
    const stranger = await t.signIn('+94772000003');
    expect((await t.call('POST', `/api/profiles/pending/${id}/confirm`, undefined, stranger)).status).toBe(404);
    expect(await (await t.call('GET', '/api/profiles/me', undefined, stranger)).json()).toEqual({ profile: null, pending: null, review: null, kyc: null });

    // The person sees it waiting, and can't make a second profile meanwhile.
    const nethmi = await t.signIn('+94772000002');
    const before = await (await t.call('GET', '/api/profiles/me', undefined, nethmi)).json();
    expect(before.profile).toBeNull();
    expect(before.pending).toMatchObject({ id, displayName: 'Nethmi', confirmedAt: null });
    expect((await t.call('PUT', '/api/profiles/me', base, nethmi)).status).toBe(409);

    expect((await t.call('POST', `/api/profiles/pending/${id}/confirm`, undefined, nethmi)).status).toBe(200);
    const after = await (await t.call('GET', '/api/profiles/me', undefined, nethmi)).json();
    expect(after.profile).toMatchObject({ id, status: 'draft' });
    expect(after.profile.confirmedAt).toBeTruthy();
    expect(after.pending).toBeNull();

    // Amma can still help edit it.
    expect((await t.call('PUT', `/api/profiles/managed/${id}`, { ...base, displayName: 'Nethmi', gender: 'woman', city: 'Galle' }, amma)).status).toBe(200);
  });

  it('lets the person decline it, which deletes it', async () => {
    const appa = await t.signIn('+94773000001');
    const { id } = await (await t.call('POST', '/api/profiles/managed', { ...base, subjectPhone: '+94773000002' }, appa)).json();
    const son = await t.signIn('+94773000002');
    expect((await t.call('POST', `/api/profiles/pending/${id}/decline`, undefined, son)).status).toBe(200);
    expect(await (await t.call('GET', '/api/profiles/managed', undefined, appa)).json()).toEqual([]);
  });

  it("refuses a second profile for a number, and edits by someone who didn't make it", async () => {
    const one = await t.signIn('+94774000001');
    const { id } = await (await t.call('POST', '/api/profiles/managed', { ...base, subjectPhone: '+94774000009' }, one)).json();
    const two = await t.signIn('+94774000002');
    expect((await t.call('POST', '/api/profiles/managed', { ...base, subjectPhone: '+94774000009' }, two)).status).toBe(409);
    expect((await t.call('PUT', `/api/profiles/managed/${id}`, base, two)).status).toBe(404);
  });
});
