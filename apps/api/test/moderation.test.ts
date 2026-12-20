import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { user } from '../src/db/schema';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
let mod: string;
beforeAll(async () => {
  t = await makeApp();
  mod = await t.signIn('+94772000000');
  await t.db.update(user).set({ role: 'moderator' }).where(eq(user.phoneNumber, '+94772000000'));
});

const base = {
  displayName: 'Nadeesha',
  gender: 'woman',
  birthDate: '1997-08-02',
  city: 'Galle',
  religion: 'buddhist',
  motherTongue: 'sinhala',
  maritalStatus: 'never_married',
  contactEmail: 'nadeesha@example.com',
  prompts: [],
};

async function submitted(phone: string) {
  const c = await t.signIn(phone);
  const { id } = await (await t.call('PUT', '/api/profiles/me', base, c)).json();
  expect((await t.call('POST', '/api/profiles/me/submit', undefined, c)).status).toBe(200);
  return { c, id };
}

describe('moderation', () => {
  it('is closed to members', async () => {
    const a = await t.signIn('+94772000001');
    expect((await t.call('GET', '/api/moderation/queue', undefined, a)).status).toBe(403);
    expect((await t.call('GET', '/api/moderation/queue')).status).toBe(401);
  });

  it('approves only after a passed ID check', async () => {
    const { c, id } = await submitted('+94772000002');
    const queue = await (await t.call('GET', '/api/moderation/queue', undefined, mod)).json();
    expect(queue.find((p: { id: string }) => p.id === id)).toMatchObject({ kyc: null });

    expect((await t.call('POST', `/api/moderation/${id}/approve`, undefined, mod)).status).toBe(409);
    expect((await t.call('POST', '/api/kyc/dev-pass', undefined, c)).status).toBe(200);
    expect((await t.call('POST', `/api/moderation/${id}/approve`, undefined, mod)).status).toBe(200);

    const me = await (await t.call('GET', '/api/profiles/me', undefined, c)).json();
    expect(me).toMatchObject({ profile: { status: 'live' }, kyc: 'passed', review: { decision: 'approved' } });
    expect((await t.call('POST', `/api/moderation/${id}/approve`, undefined, mod)).status).toBe(404);
  });

  it('rejects with a reason the member sees', async () => {
    const { c, id } = await submitted('+94772000003');
    expect((await t.call('POST', `/api/moderation/${id}/reject`, { reason: '' }, mod)).status).toBe(400);
    expect((await t.call('POST', `/api/moderation/${id}/reject`, { reason: 'Add your profession.' }, mod)).status).toBe(200);
    const me = await (await t.call('GET', '/api/profiles/me', undefined, c)).json();
    expect(me).toMatchObject({ profile: { status: 'draft' }, review: { decision: 'rejected', reason: 'Add your profession.' } });
  });

  it("never lets a moderator review their own profile", async () => {
    await t.call('PUT', '/api/profiles/me', base, mod);
    await t.call('POST', '/api/profiles/me/submit', undefined, mod);
    const { profile } = await (await t.call('GET', '/api/profiles/me', undefined, mod)).json();
    expect((await t.call('POST', `/api/moderation/${profile.id}/reject`, { reason: 'Testing.' }, mod)).status).toBe(403);
  });
});

describe('kyc', () => {
  it("never shows user A's ID check or review to user B", async () => {
    const { c: a } = await submitted('+94772000004');
    await t.call('POST', '/api/kyc/dev-pass', undefined, a);
    const b = await t.signIn('+94772000005');
    expect(await (await t.call('GET', '/api/kyc/me', undefined, a)).json()).toEqual({ status: 'passed' });
    expect(await (await t.call('GET', '/api/kyc/me', undefined, b)).json()).toEqual({ status: null });
    expect(await (await t.call('GET', '/api/profiles/me', undefined, b)).json()).toMatchObject({ review: null, kyc: null });
  });

  it('has no stand-in provider in production', async () => {
    const a = await t.signIn('+94772000006');
    process.env.NODE_ENV = 'production';
    try {
      expect((await t.call('POST', '/api/kyc/dev-pass', undefined, a)).status).toBe(404);
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });
});
