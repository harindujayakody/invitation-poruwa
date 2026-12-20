import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { profile, user } from '../src/db/schema';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const base = { religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [], city: 'Kandy', birthDate: '1996-01-01' };

async function member(phone: string, p: Record<string, unknown>) {
  const c = await t.signIn(phone);
  expect((await t.call('PUT', '/api/profiles/me', { ...base, ...p }, c)).status).toBe(201);
  const [u] = await t.db.select().from(user).where(eq(user.phoneNumber, phone));
  const [row] = await t.db.update(profile).set({ status: 'live' }).where(eq(profile.userId, u.id)).returning();
  return { c, id: row.id };
}

const call = async (method: string, path: string, c: string, body?: unknown) => {
  const r = await t.call(method, path, body, c);
  return { status: r.status, body: await r.json() };
};

let kasun: Awaited<ReturnType<typeof member>>, nimal: typeof kasun, amaya: typeof kasun, priya: typeof kasun;
beforeAll(async () => {
  kasun = await member('+94774000001', { displayName: 'Kasun', gender: 'man' });
  nimal = await member('+94774000002', { displayName: 'Nimal', gender: 'man' });
  amaya = await member('+94774000003', { displayName: 'Amaya', gender: 'woman' });
  priya = await member('+94774000004', { displayName: 'Priya', gender: 'woman' });
});

describe('interests', () => {
  it('sends once, shows on both sides, and accepting opens a chat', async () => {
    const sent = await call('POST', '/api/interests', kasun.c, { profileId: amaya.id, note: 'Hello from Kandy' });
    expect(sent.status).toBe(201);
    expect((await call('POST', '/api/interests', kasun.c, { profileId: amaya.id })).status).toBe(409);
    expect((await call('GET', `/api/interests/with/${amaya.id}`, kasun.c)).body).toEqual({ state: 'sent' });

    const inbox = (await call('GET', '/api/interests', amaya.c)).body;
    expect(inbox.received).toHaveLength(1);
    expect(inbox.received[0]).toMatchObject({ note: 'Hello from Kandy', profile: { displayName: 'Kasun' } });
    expect(inbox.received[0].profile).not.toHaveProperty('birthDate');
    expect((await call('GET', '/api/interests/counts', amaya.c)).body).toEqual({ interests: 1, messages: 0 });

    // Nobody but the recipient can answer it.
    expect((await call('POST', `/api/interests/${sent.body.id}/accept`, kasun.c)).status).toBe(404);
    expect((await call('POST', `/api/interests/${sent.body.id}/accept`, priya.c)).status).toBe(404);

    const accepted = await call('POST', `/api/interests/${sent.body.id}/accept`, amaya.c);
    expect(accepted.body.conversationId).toBeTruthy();
    expect((await call('GET', `/api/interests/with/${kasun.id}`, amaya.c)).body).toEqual({ state: 'connected', conversationId: accepted.body.conversationId });
    expect((await call('GET', '/api/interests', kasun.c)).body.accepted[0]).toMatchObject({ conversationId: accepted.body.conversationId });
  });

  it('sending back an interest you received accepts it', async () => {
    await call('POST', '/api/interests', nimal.c, { profileId: priya.id });
    expect((await call('GET', `/api/interests/with/${nimal.id}`, priya.c)).body.state).toBe('received');
    const back = await call('POST', '/api/interests', priya.c, { profileId: nimal.id });
    expect(back.body).toMatchObject({ status: 'accepted' });
    expect((await call('GET', '/api/chats', nimal.c)).body.map((x: { id: string }) => x.id)).toEqual([back.body.conversationId]);
  });

  it('keeps a decline quiet and refuses my own gender or unknown profiles', async () => {
    const sent = await call('POST', '/api/interests', nimal.c, { profileId: amaya.id });
    expect((await call('POST', `/api/interests/${sent.body.id}/decline`, amaya.c)).body).toEqual({ status: 'declined' });
    expect((await call('GET', '/api/interests', nimal.c)).body.sent).toHaveLength(1);
    expect((await call('GET', '/api/interests', amaya.c)).body.received).toHaveLength(0);
    expect((await call('POST', '/api/interests', nimal.c, { profileId: kasun.id })).status).toBe(404);
    expect((await call('POST', '/api/interests', nimal.c, { profileId: 'nope' })).status).toBe(404);
  });
});

describe('chats', () => {
  it('lets only the two members read and write, and tracks unread', async () => {
    const [convo] = (await call('GET', '/api/chats', kasun.c)).body;
    expect(convo).toMatchObject({ profile: { displayName: 'Amaya' }, last: null, unread: 0 });

    expect((await call('POST', `/api/chats/${convo.id}/messages`, kasun.c, { body: '  Hi Amaya!  ' })).body).toMatchObject({ body: 'Hi Amaya!', mine: true });
    expect((await call('POST', `/api/chats/${convo.id}/messages`, kasun.c, { body: '   ' })).status).toBe(400);
    expect((await call('GET', '/api/interests/counts', amaya.c)).body.messages).toBe(1);
    expect((await call('GET', '/api/chats', amaya.c)).body[0]).toMatchObject({ unread: 1, last: { body: 'Hi Amaya!', mine: false } });

    const thread = (await call('GET', `/api/chats/${convo.id}`, amaya.c)).body;
    expect(thread).toMatchObject({ profile: { displayName: 'Kasun' }, messages: [{ body: 'Hi Amaya!', mine: false }] });
    expect((await call('GET', '/api/interests/counts', amaya.c)).body.messages).toBe(0);

    // Someone outside the pair sees nothing and can't post.
    expect((await call('GET', `/api/chats/${convo.id}`, nimal.c)).status).toBe(404);
    expect((await call('POST', `/api/chats/${convo.id}/messages`, priya.c, { body: 'hi' })).status).toBe(404);
    expect((await call('GET', '/api/chats', priya.c)).body.map((x: { id: string }) => x.id)).not.toContain(convo.id);
  });

  it('stops new messages once the other profile is no longer live', async () => {
    const [convo] = (await call('GET', '/api/chats', kasun.c)).body;
    await t.db.update(profile).set({ status: 'paused' }).where(eq(profile.id, amaya.id));
    expect((await call('POST', `/api/chats/${convo.id}/messages`, kasun.c, { body: 'Still there?' })).status).toBe(409);
    expect((await call('GET', '/api/chats', kasun.c)).body).toEqual([]);
    await t.db.update(profile).set({ status: 'live' }).where(eq(profile.id, amaya.id));
  });
});
