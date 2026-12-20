import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { profile } from '../src/db/schema';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
let kasun: Awaited<ReturnType<typeof t.member>>, amaya: typeof kasun;
beforeAll(async () => {
  t = await makeApp();
  kasun = await t.member('+94774000001', { displayName: 'Kasun' });
  amaya = await t.member('+94774000002', { displayName: 'Amaya', gender: 'woman' }, { plan: 'standard' });
});

// Listed ads by women, for limit tests.
const ads = async (n: number) =>
  Promise.all(Array.from({ length: n }, (_, i) => t.member(`+94774100${String(i).padStart(3, '0')}`, { displayName: `Ad${i}`, gender: 'woman' }, { plan: 'standard' })));

describe('chats', () => {
  it('opens from an ad, lets only the two members read and write, and tracks unread', async () => {
    const started = await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id });
    expect(started.status).toBe(201);
    const id = started.body.id;
    // Writing again reopens the same chat.
    expect((await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id })).body).toEqual({ id });

    await t.json('POST', `/api/chats/${id}/messages`, kasun.c, { body: 'Hello Amaya' });
    expect((await t.json('GET', '/api/chats/unread', amaya.c)).body).toEqual({ messages: 1 });
    const thread = (await t.json('GET', `/api/chats/${id}`, amaya.c)).body;
    expect(thread).toMatchObject({ profile: { displayName: 'Kasun' }, messages: [{ body: 'Hello Amaya', mine: false }] });
    expect((await t.json('GET', '/api/chats/unread', amaya.c)).body).toEqual({ messages: 0 });

    // Amaya can open Kasun's unlisted profile because they're chatting.
    expect((await t.json('GET', `/api/ads/${kasun.id}`, amaya.c)).body).toMatchObject({ displayName: 'Kasun' });

    const stranger = await t.member('+94774000003', { displayName: 'Ruwan' });
    expect((await t.json('GET', `/api/chats/${id}`, stranger.c)).status).toBe(404);
    expect((await t.json('POST', `/api/chats/${id}/messages`, stranger.c, { body: 'hi' })).status).toBe(404);
  });

  it('needs an approved profile, and only listed ads can be written to', async () => {
    const draft = await t.member('+94774000004', { displayName: 'Saman' }, { live: false });
    expect((await t.json('POST', '/api/chats', draft.c, { profileId: amaya.id })).body).toEqual({ error: 'profile_not_live' });
    expect((await t.json('POST', '/api/chats', amaya.c, { profileId: draft.id })).status).toBe(404);
    expect((await t.json('POST', '/api/chats')).status).toBe(401);
  });

  it('caps new chats a day by plan: free 5, Standard 25', async () => {
    const free = await t.member('+94774000005', { displayName: 'Free' });
    const targets = await ads(6);
    for (const p of targets.slice(0, 5)) expect((await t.json('POST', '/api/chats', free.c, { profileId: p.id })).status).toBe(201);
    expect((await t.json('POST', '/api/chats', free.c, { profileId: targets[5].id })).body).toEqual({ error: 'daily_limit', plan: 'free', limit: 5 });
    // Replying in a chat someone else started doesn't count.
    expect((await t.json('POST', '/api/chats', targets[0].c, { profileId: free.id })).status).toBe(200);
    // Standard gets more than 5.
    const standard = await t.member('+94774000006', { displayName: 'Standard' }, { plan: 'standard' });
    for (const p of targets) expect((await t.json('POST', '/api/chats', standard.c, { profileId: p.id })).status).toBe(201);
  });

  it('shows photos and horoscope only when both sides share', async () => {
    const { body } = await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id });
    const put = (c: string, s: object) => t.json('PUT', `/api/chats/${body.id}/sharing`, c, s);
    expect((await put(kasun.c, { photos: true })).body).toEqual({ mine: { photos: true, horoscope: false }, theirs: { photos: false, horoscope: false }, photos: false, horoscope: false });
    expect((await put(amaya.c, { photos: true, horoscope: true })).body).toMatchObject({ photos: true, horoscope: false });
    expect((await t.json('GET', `/api/chats/${body.id}`, kasun.c)).body.sharing).toMatchObject({ photos: true, horoscope: false, theirs: { horoscope: true } });
    expect((await put(kasun.c, { photos: false })).body.photos).toBe(false);
  });

  it('stops new messages once the other profile is no longer live', async () => {
    const { body } = await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id });
    await t.db.update(profile).set({ status: 'paused' }).where(eq(profile.id, amaya.id));
    expect((await t.json('POST', `/api/chats/${body.id}/messages`, kasun.c, { body: 'Still there?' })).body).toEqual({ error: 'unavailable' });
    await t.db.update(profile).set({ status: 'live' }).where(eq(profile.id, amaya.id));
  });
});
