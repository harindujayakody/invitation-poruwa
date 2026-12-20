import { scamFlags } from '@suba/shared';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { moderationItem, profile, user } from '../src/db/schema';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const base = { religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [], city: 'Kandy', birthDate: '1996-01-01' };

async function member(phone: string, p: Record<string, unknown>) {
  const c = await t.signIn(phone);
  expect((await t.call('PUT', '/api/profiles/me', { ...base, ...p }, c)).status).toBe(201);
  const [u] = await t.db.select().from(user).where(eq(user.phoneNumber, phone));
  const [row] = await t.db.update(profile).set({ status: 'live' }).where(eq(profile.userId, u.id)).returning();
  return { c, id: row.id, userId: u.id };
}
const call = async (method: string, path: string, c: string, body?: unknown) => {
  const r = await t.call(method, path, body, c);
  return { status: r.status, body: await r.json() };
};
const searchNames = async (c: string) => (await call('GET', '/api/people/search', c)).body.results.map((p: { displayName: string }) => p.displayName).sort();
const statusOf = async (id: string) => (await t.db.select({ s: profile.status }).from(profile).where(eq(profile.id, id)))[0]?.s;

let kasun: Awaited<ReturnType<typeof member>>, amaya: typeof kasun, priya: typeof kasun, mod: string;
beforeAll(async () => {
  kasun = await member('+94775000001', { displayName: 'Kasun', gender: 'man' });
  amaya = await member('+94775000002', { displayName: 'Amaya', gender: 'woman' });
  priya = await member('+94775000003', { displayName: 'Priya', gender: 'woman' });
  mod = await t.signIn('+94775000009');
  await t.db.update(user).set({ role: 'moderator' }).where(eq(user.phoneNumber, '+94775000009'));
});

describe('scam flags', () => {
  it('spots numbers, other apps, links and money talk', () => {
    expect(scamFlags('Call me on 077 123 4567')).toEqual(['phone']);
    expect(scamFlags('add me on WhatsApp')).toEqual(['off_app']);
    expect(scamFlags('see www.example.com')).toEqual(['link']);
    expect(scamFlags('I need Rs. 50000 for the customs fee')).toEqual(['money']);
    expect(scamFlags('මට මුදල් ටිකක් ඕනේ')).toEqual(['money']);
    expect(scamFlags('My parents are in Kandy, born 1995.')).toEqual([]);
  });
});

describe('block', () => {
  it('hides both members from each other everywhere until unblocked', async () => {
    const sent = await call('POST', '/api/interests', kasun.c, { profileId: amaya.id });
    const { body: chat } = await call('POST', `/api/interests/${sent.body.id}/accept`, amaya.c);
    await call('POST', `/api/chats/${chat.conversationId}/messages`, kasun.c, { body: 'Send me Rs. 5000' });
    expect((await call('GET', `/api/chats/${chat.conversationId}`, amaya.c)).body.messages[0].flags).toEqual(['money']);

    expect((await call('POST', '/api/blocks', amaya.c, { profileId: kasun.id })).status).toBe(201);
    expect(await searchNames(kasun.c)).toEqual(['Priya']);
    expect(await searchNames(amaya.c)).toEqual([]);
    expect((await call('GET', `/api/people/profiles/${amaya.id}`, kasun.c)).status).toBe(404);
    expect((await call('POST', '/api/interests', kasun.c, { profileId: amaya.id })).status).toBe(404);
    expect((await call('GET', '/api/chats', kasun.c)).body).toEqual([]);
    expect((await call('GET', `/api/chats/${chat.conversationId}`, kasun.c)).status).toBe(404);
    expect((await call('POST', `/api/chats/${chat.conversationId}/messages`, kasun.c, { body: 'hi?' })).status).toBe(409);
    expect((await call('GET', '/api/interests/counts', amaya.c)).body).toEqual({ interests: 0, messages: 0 });

    // Only Amaya sees or lifts her block.
    expect((await call('GET', '/api/blocks', kasun.c)).body).toEqual([]);
    expect((await call('DELETE', `/api/blocks/${amaya.id}`, kasun.c)).status).toBe(404);
    expect((await call('GET', '/api/blocks', amaya.c)).body).toMatchObject([{ profileId: kasun.id, displayName: 'Kasun' }]);
    expect((await call('DELETE', `/api/blocks/${kasun.id}`, amaya.c)).status).toBe(200);
    expect(await searchNames(kasun.c)).toEqual(['Amaya', 'Priya']);
  });
});

describe('reports', () => {
  it('reach moderators, who can dismiss one or suspend the profile', async () => {
    expect((await call('POST', '/api/reports', kasun.c, { profileId: priya.id, reason: 'scam', details: 'Asked for money', block: true })).body).toEqual({ reported: true, blocked: true });
    expect(await searchNames(kasun.c)).toEqual(['Amaya']);
    await call('POST', '/api/reports', amaya.c, { profileId: kasun.id, reason: 'other' });
    expect((await call('POST', '/api/reports', kasun.c, { profileId: kasun.id, reason: 'fake' })).status).toBe(404);
    expect((await call('POST', '/api/reports', kasun.c, { profileId: priya.id, reason: 'rude' })).status).toBe(400);

    expect((await call('GET', '/api/moderation/reports', kasun.c)).status).toBe(403);
    const queue = (await call('GET', '/api/moderation/reports', mod)).body;
    expect(queue).toHaveLength(2);
    const scam = queue.find((r: { reason: string }) => r.reason === 'scam');
    expect(scam).toMatchObject({ reporter: 'Kasun', details: 'Asked for money', profile: { displayName: 'Priya' }, openReports: 1 });

    expect((await call('POST', `/api/moderation/reports/${scam.id}/suspend`, mod)).body).toEqual({ status: 'suspended' });
    expect(await statusOf(priya.id)).toBe('suspended');
    expect((await call('GET', '/api/people/search', priya.c)).status).toBe(403);
    const other = queue.find((r: { reason: string }) => r.reason === 'other');
    expect((await call('POST', `/api/moderation/reports/${other.id}/dismiss`, mod)).body).toEqual({ status: 'dismissed' });
    expect(await statusOf(kasun.id)).toBe('live');
    expect((await call('GET', '/api/moderation/reports', mod)).body).toEqual([]);
  });
});

describe('pause', () => {
  it('hides a live profile; resuming goes live unless it was edited since approval', async () => {
    await t.db.insert(moderationItem).values({ id: crypto.randomUUID(), profileId: amaya.id, moderatorId: (await t.db.select().from(user).where(eq(user.role, 'moderator')))[0].id, decision: 'approved', createdAt: new Date(Date.now() + 1000) });
    expect((await call('POST', '/api/profiles/me/pause', amaya.c)).body).toEqual({ status: 'paused' });
    expect(await searchNames(kasun.c)).toEqual([]);
    expect((await call('POST', '/api/profiles/me/pause', amaya.c)).status).toBe(409);
    expect((await call('POST', '/api/profiles/me/resume', amaya.c)).body).toEqual({ status: 'live' });

    await call('POST', '/api/profiles/me/pause', amaya.c);
    await new Promise((r) => setTimeout(r, 1100));
    await call('PUT', '/api/profiles/me', amaya.c, { ...base, displayName: 'Amaya S', gender: 'woman' });
    expect(await statusOf(amaya.id)).toBe('paused');
    expect((await call('POST', '/api/profiles/me/resume', amaya.c)).body).toEqual({ status: 'in_review' });
  });
});

describe('account deletion', () => {
  it('removes my account and profile, keeps family profiles others confirmed, and refuses staff', async () => {
    await t.db.update(profile).set({ createdBy: kasun.userId }).where(eq(profile.id, priya.id));
    expect((await call('DELETE', '/api/me', kasun.c)).body).toEqual({ deleted: true });
    expect(await t.db.select().from(user).where(eq(user.id, kasun.userId))).toEqual([]);
    expect(await statusOf(kasun.id)).toBeUndefined();
    expect((await t.db.select({ by: profile.createdBy }).from(profile).where(eq(profile.id, priya.id)))[0].by).toBe(priya.userId);
    expect((await t.call('GET', '/api/me', undefined, kasun.c)).status).toBe(401);
    expect((await call('DELETE', '/api/me', mod)).status).toBe(409);
  });
});
