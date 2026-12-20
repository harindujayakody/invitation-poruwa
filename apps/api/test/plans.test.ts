import { WEB_PRICES_LKR } from '@suba/shared';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { grant, planOf } from '../src/billing';
import { paymentOrder, profile, subscription, user } from '../src/db/schema';
import { runDailyMatches } from '../src/matching';
import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => {
  process.env.PAYHERE_MERCHANT_ID = '1211149';
  process.env.PAYHERE_SECRET = 'test-secret';
  t = await makeApp();
});
afterAll(() => {
  delete process.env.PAYHERE_MERCHANT_ID;
  delete process.env.PAYHERE_SECRET;
});

const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();
const base = { religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [], city: 'Kandy', birthDate: '1996-01-01' };

async function member(phone: string, p: Record<string, unknown>) {
  const c = await t.signIn(phone);
  await t.call('PUT', '/api/profiles/me', { ...base, ...p }, c);
  const [u] = await t.db.select().from(user).where(eq(user.phoneNumber, phone));
  const [row] = await t.db.update(profile).set({ status: 'live' }).where(eq(profile.userId, u.id)).returning();
  return { c, id: row.id, userId: u.id };
}
const call = async (method: string, path: string, c: string, body?: unknown) => {
  const r = await t.call(method, path, body, c);
  return { status: r.status, body: await r.json() };
};
const notify = (fields: Record<string, string>) =>
  t.app.request('/api/billing/payhere/notify', { method: 'POST', body: new URLSearchParams(fields) });
const signed = (order: string, amount: string, status = '2', extra: Record<string, string> = {}) => ({
  merchant_id: '1211149',
  order_id: order,
  payment_id: `pay-${order}`,
  payhere_amount: amount,
  payhere_currency: 'LKR',
  status_code: status,
  md5sig: md5(`1211149${order}${amount}LKR${status}${md5('test-secret')}`),
  ...extra,
});

let kasun: Awaited<ReturnType<typeof member>>, amaya: typeof kasun, priya: typeof kasun, sanda: typeof kasun;
beforeAll(async () => {
  kasun = await member('+94776000001', { displayName: 'Kasun', gender: 'man' });
  amaya = await member('+94776000002', { displayName: 'Amaya', gender: 'woman', motherTongue: 'tamil' });
  priya = await member('+94776000003', { displayName: 'Priya', gender: 'woman' });
  sanda = await member('+94776000004', { displayName: 'Sanda', gender: 'woman' });
});

describe('plans', () => {
  it('free members get basic filters and 5 interests a day; Gold opens the rest', async () => {
    expect((await call('GET', '/api/billing/me', kasun.c)).body).toMatchObject({ plan: 'free', features: [], webPayments: true });
    expect((await call('GET', '/api/people/search?religion=buddhist', kasun.c)).status).toBe(200);
    expect((await call('GET', '/api/people/search?motherTongue=tamil', kasun.c)).body).toEqual({ error: 'plan_required', feature: 'advanced_filters' });

    // Five interests, then the limit.
    const extra = await Promise.all(['+94776000011', '+94776000012', '+94776000013'].map((p, i) => member(p, { displayName: `W${i}`, gender: 'woman' })));
    for (const p of [amaya, priya, sanda, ...extra.slice(0, 2)]) expect((await call('POST', '/api/interests', kasun.c, { profileId: p.id })).status).toBe(201);
    expect((await call('POST', '/api/interests', kasun.c, { profileId: extra[2].id })).body).toEqual({ error: 'daily_limit', plan: 'free', limit: 5 });

    await grant(t.db, { userId: kasun.userId, plan: 'gold', months: 1, source: 'payhere', externalId: 'g1' });
    expect((await call('POST', '/api/interests', kasun.c, { profileId: extra[2].id })).status).toBe(201);
    expect((await call('GET', '/api/people/search?motherTongue=tamil', kasun.c)).body.results.map((p: { displayName: string }) => p.displayName)).toEqual(['Amaya']);
  });

  it('adds paid time after time already paid, and a repeated payment adds nothing', async () => {
    const { endsAt: first } = await planOf(t.db, kasun.userId);
    expect(await grant(t.db, { userId: kasun.userId, plan: 'gold', months: 1, source: 'payhere', externalId: 'g1' })).toBe(false);
    await grant(t.db, { userId: kasun.userId, plan: 'gold', months: 3, source: 'payhere', externalId: 'g2' });
    const { plan, endsAt } = await planOf(t.db, kasun.userId);
    expect(plan).toBe('gold');
    expect(Math.round((+endsAt! - +first!) / 86_400_000)).toBeGreaterThanOrEqual(89);
  });
});

describe('who viewed me', () => {
  it('shows the count to free members and the people to Gold', async () => {
    await call('GET', `/api/people/profiles/${amaya.id}`, kasun.c);
    expect((await call('GET', '/api/people/viewers', amaya.c)).body).toEqual({ count: 1, viewers: [], locked: true });
    await grant(t.db, { userId: amaya.userId, plan: 'gold', months: 1, source: 'payhere', externalId: 'g3' });
    const r = (await call('GET', '/api/people/viewers', amaya.c)).body;
    expect(r).toMatchObject({ count: 1, locked: false, viewers: [{ displayName: 'Kasun' }] });
    expect(r.viewers[0]).not.toHaveProperty('birthDate');
  });
});

describe('platinum', () => {
  it('incognito hides me except from people I sent an interest to, and leaves no visits', async () => {
    expect((await call('POST', '/api/profiles/me/incognito', priya.c, { on: true })).status).toBe(402);
    await grant(t.db, { userId: priya.userId, plan: 'platinum', months: 1, source: 'payhere', externalId: 'p1' });
    expect((await call('POST', '/api/profiles/me/incognito', priya.c, { on: true })).body).toEqual({ incognito: true });

    const other = await member('+94776000021', { displayName: 'Ruwan', gender: 'man' });
    const names = async (c: string) => (await call('GET', '/api/people/search', c)).body.results.map((p: { displayName: string }) => p.displayName);
    expect(await names(other.c)).not.toContain('Priya');
    expect((await call('GET', `/api/people/profiles/${priya.id}`, other.c)).status).toBe(404);
    await call('POST', '/api/interests', priya.c, { profileId: other.id });
    expect(await names(other.c)).toContain('Priya');

    await call('GET', `/api/people/profiles/${other.id}`, priya.c);
    expect((await call('GET', '/api/people/viewers', other.c)).body.count).toBe(0);

    // When Platinum runs out, the nightly job switches incognito off.
    await t.db.update(subscription).set({ endsAt: new Date(Date.now() - 1000) }).where(eq(subscription.userId, priya.userId));
    await runDailyMatches(t.db);
    expect((await t.db.select({ i: profile.incognito }).from(profile).where(eq(profile.id, priya.id)))[0].i).toBe(false);
  });

  it('boosts a profile to the top of search once a week', async () => {
    expect((await call('POST', '/api/profiles/me/boost', sanda.c)).status).toBe(402);
    await grant(t.db, { userId: sanda.userId, plan: 'platinum', months: 1, source: 'payhere', externalId: 'p2' });
    expect((await call('POST', '/api/profiles/me/boost', sanda.c)).status).toBe(200);
    expect((await call('POST', '/api/profiles/me/boost', sanda.c)).body.error).toBe('boost_used');
    expect((await call('GET', '/api/people/search', kasun.c)).body.results[0].displayName).toBe('Sanda');
  });
});

describe('PayHere', () => {
  it('builds a signed checkout and grants the plan only on a valid, signed success', async () => {
    expect((await call('POST', '/api/billing/payhere/checkout', kasun.c, { plan: 'platinum', months: 3, email: 'nope' })).status).toBe(400);
    const { body } = await call('POST', '/api/billing/payhere/checkout', amaya.c, { plan: 'platinum', months: 3, email: 'amaya@example.com' });
    const amount = WEB_PRICES_LKR.platinum[3].toFixed(2);
    expect(body.fields).toMatchObject({ merchant_id: '1211149', currency: 'LKR', amount, email: 'amaya@example.com', first_name: 'Amaya' });
    expect(body.fields.hash).toBe(md5(`1211149${body.fields.order_id}${amount}LKR${md5('test-secret')}`));
    const order = body.fields.order_id;

    // Forged, wrong amount, and not-yet-paid notices change nothing.
    expect((await notify({ ...signed(order, amount), md5sig: 'FORGED' })).status).toBe(400);
    expect((await notify(signed(order, '10.00'))).status).toBe(400);
    expect((await notify(signed(order, amount, '0'))).status).toBe(200);
    expect((await planOf(t.db, amaya.userId)).plan).toBe('gold');

    expect((await notify(signed(order, amount))).status).toBe(200);
    expect((await notify(signed(order, amount))).status).toBe(200);
    expect((await planOf(t.db, amaya.userId)).plan).toBe('platinum');
    expect((await t.db.select().from(subscription).where(eq(subscription.userId, amaya.userId))).filter((s) => s.plan === 'platinum')).toHaveLength(1);
    expect((await t.db.select({ s: paymentOrder.status }).from(paymentOrder).where(eq(paymentOrder.id, order)))[0].s).toBe('paid');
  });

  it('refuses checkout when PayHere is not set up', async () => {
    delete process.env.PAYHERE_SECRET;
    expect((await call('POST', '/api/billing/payhere/checkout', kasun.c, { plan: 'gold', months: 1, email: 'k@example.com' })).body).toEqual({ error: 'payments_not_configured' });
    process.env.PAYHERE_SECRET = 'test-secret';
  });
});
