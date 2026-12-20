import { beforeAll, describe, expect, it } from 'vitest';

import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
let kasun: Awaited<ReturnType<typeof t.member>>, amaya: typeof kasun, nimali: typeof kasun, dilani: typeof kasun;
beforeAll(async () => {
  t = await makeApp();
  kasun = await t.member('+94773000001', { displayName: 'Kasun', contactEmail: 'kasun@example.com' }, { plan: 'standard' });
  amaya = await t.member('+94773000002', { displayName: 'Amaya', gender: 'woman', city: 'Colombo', contactEmail: 'amaya@example.com' }, { plan: 'standard' });
  nimali = await t.member('+94773000003', { displayName: 'Nimali', gender: 'woman', profession: 'Nurse' }, { plan: 'premium' });
  // Approved but on the free plan: not listed.
  dilani = await t.member('+94773000004', { displayName: 'Dilani', gender: 'woman' });
});

const ids = (r: { results: { id: string }[] }) => r.results.map((p) => p.id);

describe('browsing ads', () => {
  it('is open to guests, with first names but no last names, emails or birth dates', async () => {
    const { status, body } = await t.json('GET', '/api/ads?gender=woman');
    expect(status).toBe(200);
    // Premium first, then the newest.
    expect(ids(body)).toEqual([nimali.id, amaya.id]);
    expect(body.results[1]).toMatchObject({ displayName: 'Amaya', lastName: null, contactEmail: null, age: expect.any(Number), city: 'Colombo', featured: false, sample: false });
    expect(body.results[0].featured).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/birthDate|userId|\+9477/);
    // Guests can search first names.
    expect(ids((await t.json('GET', '/api/ads?q=Amaya')).body)).toEqual([amaya.id]);
    expect(ids((await t.json('GET', '/api/ads?q=Nurse')).body)).toEqual([nimali.id]);
  });

  it('shows names and emails to signed-in members, and lists only live ads with a paid plan', async () => {
    const someone = await t.signIn('+94773000010');
    const { body } = await t.json('GET', '/api/ads?gender=woman', someone);
    expect(body.results.find((p: { id: string }) => p.id === amaya.id)).toMatchObject({ displayName: 'Amaya', contactEmail: 'amaya@example.com' });
    expect(ids(body)).not.toContain(dilani.id);
    expect((await t.json('GET', `/api/ads/${dilani.id}`, someone)).status).toBe(404);
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).body).toMatchObject({ displayName: 'Amaya', lastName: null, city: 'Colombo' });
  });

  it('never shows me my own ad', async () => {
    expect(ids((await t.json('GET', '/api/ads?gender=man', kasun.c)).body)).toEqual([]);
    expect(ids((await t.json('GET', '/api/ads?gender=man', amaya.c)).body)).toEqual([kasun.id]);
  });

  it('rejects bad filters', async () => {
    expect((await t.json('GET', '/api/ads?religion=jedi')).status).toBe(400);
  });
});

describe('saved searches', () => {
  it('belong to the account and need sign-in', async () => {
    expect((await t.json('GET', '/api/searches')).status).toBe(401);
    const c = await t.signIn('+94773000011');
    expect((await t.json('POST', '/api/searches', c, { name: 'Colombo', filters: { city: 'Colombo' } })).status).toBe(201);
    expect((await t.json('GET', '/api/searches', c)).body).toHaveLength(1);
    expect((await t.json('GET', '/api/searches', kasun.c)).body).toEqual([]);
  });
});
