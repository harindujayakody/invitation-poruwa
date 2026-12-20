import { WEB_PRICES_LKR } from '@suba/shared';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { grant, planOf } from '../src/billing';
import { paymentOrder, subscription } from '../src/db/schema';
import { makeApp } from './helpers';

const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();
let t: Awaited<ReturnType<typeof makeApp>>;
let amaya: Awaited<ReturnType<typeof t.member>>;
beforeAll(async () => {
  Object.assign(process.env, { PAYHERE_MERCHANT_ID: '1211149', PAYHERE_SECRET: 'test-secret' });
  t = await makeApp();
  amaya = await t.member('+94775500001', { displayName: 'Amaya', gender: 'woman' });
});
afterAll(() => {
  delete process.env.PAYHERE_MERCHANT_ID;
  delete process.env.PAYHERE_SECRET;
});

const signed = (order: string, amount: string, status = '2') => ({
  merchant_id: '1211149',
  order_id: order,
  payment_id: `pay-${order}`,
  payhere_amount: amount,
  payhere_currency: 'LKR',
  status_code: status,
  md5sig: md5(`1211149${order}${amount}LKR${status}${md5('test-secret')}`),
});
const notify = (f: Record<string, string>) => t.app.request('/api/billing/payhere/notify', { method: 'POST', body: new URLSearchParams(f) });

describe('plans', () => {
  it('free members can message 5 a day and not post; paid plans post', async () => {
    expect((await t.json('GET', '/api/billing/me', amaya.c)).body).toMatchObject({ plan: 'free', chatsPerDay: 5, canPost: false, webPayments: true });
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).status).toBe(404);
    await grant(t.db, { userId: amaya.userId, plan: 'standard', months: 1, source: 'payhere', externalId: 'x1' });
    expect((await t.json('GET', '/api/billing/me', amaya.c)).body).toMatchObject({ plan: 'standard', chatsPerDay: 25, canPost: true });
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).status).toBe(200);
  });

  it('adds paid time after time already paid, and a repeated payment adds nothing', async () => {
    const before = (await planOf(t.db, amaya.userId)).endsAt!;
    expect(await grant(t.db, { userId: amaya.userId, plan: 'standard', months: 1, source: 'payhere', externalId: 'x2' })).toBe(true);
    expect(await grant(t.db, { userId: amaya.userId, plan: 'standard', months: 1, source: 'payhere', externalId: 'x2' })).toBe(false);
    expect(+(await planOf(t.db, amaya.userId)).endsAt!).toBeGreaterThan(+before);
  });
});

describe('PayHere', () => {
  it('builds a signed checkout and grants the plan only on a valid, signed success', async () => {
    expect((await t.json('POST', '/api/billing/payhere/checkout', amaya.c, { plan: 'premium', email: 'nope' })).status).toBe(400);
    const { body } = await t.json('POST', '/api/billing/payhere/checkout', amaya.c, { plan: 'premium', email: 'amaya@example.com' });
    const amount = WEB_PRICES_LKR.premium.toFixed(2);
    expect(body.fields).toMatchObject({ merchant_id: '1211149', currency: 'LKR', amount, items: 'suba.lk Premium, 1 month', first_name: 'Amaya' });
    expect(body.fields.hash).toBe(md5(`1211149${body.fields.order_id}${amount}LKR${md5('test-secret')}`));
    const order = body.fields.order_id;

    expect((await notify({ ...signed(order, amount), md5sig: 'FORGED' })).status).toBe(400);
    expect((await notify(signed(order, '10.00'))).status).toBe(400);
    expect((await notify(signed(order, amount, '0'))).status).toBe(200);
    expect((await planOf(t.db, amaya.userId)).plan).toBe('standard');

    expect((await notify(signed(order, amount))).status).toBe(200);
    expect((await notify(signed(order, amount))).status).toBe(200);
    expect((await planOf(t.db, amaya.userId)).plan).toBe('premium');
    expect((await t.db.select().from(subscription).where(eq(subscription.userId, amaya.userId))).filter((s) => s.plan === 'premium')).toHaveLength(1);
    expect((await t.db.select({ s: paymentOrder.status }).from(paymentOrder).where(eq(paymentOrder.id, order)))[0].s).toBe('paid');
    // Premium ads are featured.
    expect((await t.json('GET', `/api/ads/${amaya.id}`)).body.featured).toBe(true);
  });

  it('refuses checkout when PayHere is not set up', async () => {
    delete process.env.PAYHERE_SECRET;
    expect((await t.json('POST', '/api/billing/payhere/checkout', amaya.c, { plan: 'standard', email: 'a@example.com' })).body).toEqual({ error: 'payments_not_configured' });
    process.env.PAYHERE_SECRET = 'test-secret';
  });
});
