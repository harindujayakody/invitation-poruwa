import { canPost, CHATS_PER_DAY, checkoutInput, PAID_PLANS, PLANS, WEB_PRICES_LKR, type PaidPlan, type Plan } from '@suba/shared';
import { createHash } from 'node:crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { Hono } from 'hono';

import type { Db } from './db';
import { paymentOrder, profile, subscription } from './db/schema';

type Env = { Variables: { user: { id: string; phoneNumber?: string | null } | null } };

const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();
const rank = (p: Plan) => PLANS.indexOf(p);

// The best plan a member has paid time on right now.
export async function planOf(db: Db, userId: string): Promise<{ plan: Plan; endsAt: Date | null }> {
  const rows = await db
    .select({ plan: subscription.plan, endsAt: subscription.endsAt })
    .from(subscription)
    .where(and(eq(subscription.userId, userId), gt(subscription.endsAt, new Date())));
  const best = rows.sort((a, b) => rank(b.plan) - rank(a.plan) || +b.endsAt - +a.endsAt)[0];
  return best ? { plan: best.plan, endsAt: best.endsAt } : { plan: 'free', endsAt: null };
}

// Adds paid time, after any time already paid on the same plan. A repeated payment id adds nothing.
export async function grant(db: Db, g: { userId: string; plan: PaidPlan; months: number; source: 'payhere' | 'play'; externalId: string }) {
  const [last] = await db
    .select({ endsAt: subscription.endsAt })
    .from(subscription)
    .where(and(eq(subscription.userId, g.userId), eq(subscription.plan, g.plan), gt(subscription.endsAt, new Date())))
    .orderBy(desc(subscription.endsAt))
    .limit(1);
  const startsAt = last?.endsAt ?? new Date();
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + g.months);
  const inserted = await db
    .insert(subscription)
    .values({ id: crypto.randomUUID(), userId: g.userId, plan: g.plan, source: g.source, externalId: g.externalId, startsAt, endsAt })
    .onConflictDoNothing()
    .returning({ id: subscription.id });
  return inserted.length > 0;
}

function payhere() {
  const merchantId = process.env.PAYHERE_MERCHANT_ID;
  const secret = process.env.PAYHERE_SECRET;
  if (!merchantId || !secret) return null;
  return {
    merchantId,
    secretHash: md5(secret),
    url: process.env.PAYHERE_LIVE === '1' ? 'https://www.payhere.lk/pay/checkout' : 'https://sandbox.payhere.lk/pay/checkout',
  };
}

export function billingRoutes(db: Db) {
  const app = new Hono<Env>();

  app.get('/me', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    const { plan, endsAt } = await planOf(db, me.id);
    return c.json({ plan, endsAt, chatsPerDay: CHATS_PER_DAY[plan], canPost: canPost(plan), webPayments: !!payhere() });
  });

  // The fields the web app posts to PayHere's checkout page. PayHere then calls /payhere/notify.
  app.post('/payhere/checkout', async (c) => {
    const me = c.get('user');
    if (!me) return c.json({ error: 'unauthorized' }, 401);
    const ph = payhere();
    if (!ph) return c.json({ error: 'payments_not_configured' }, 503);
    const parsed = checkoutInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { plan, email } = parsed.data;
    const months = 1;
    const [own] = await db.select({ displayName: profile.displayName, city: profile.city }).from(profile).where(eq(profile.userId, me.id));
    const amount = WEB_PRICES_LKR[plan];
    const orderId = crypto.randomUUID();
    await db.insert(paymentOrder).values({ id: orderId, userId: me.id, plan, months, amount });
    const amountText = amount.toFixed(2);
    const web = process.env.WEB_URL ?? 'http://localhost:8081';
    return c.json({
      url: ph.url,
      fields: {
        merchant_id: ph.merchantId,
        return_url: `${web}/plans?paid=1`,
        cancel_url: `${web}/plans`,
        notify_url: `${process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'}/api/billing/payhere/notify`,
        order_id: orderId,
        items: `suba.lk ${plan === 'standard' ? 'Standard' : 'Premium'}, 1 month`,
        currency: 'LKR',
        amount: amountText,
        first_name: own?.displayName ?? 'Member',
        last_name: '',
        email,
        phone: me.phoneNumber ?? '',
        address: '',
        city: own?.city ?? '',
        country: 'Sri Lanka',
        hash: md5(`${ph.merchantId}${orderId}${amountText}LKR${ph.secretHash}`),
      },
    });
  });

  // PayHere's server-to-server notice. Only a correctly signed success for the right amount adds time.
  app.post('/payhere/notify', async (c) => {
    const ph = payhere();
    if (!ph) return c.text('not configured', 503);
    const f = (await c.req.parseBody()) as Record<string, string>;
    const sig = md5(`${f.merchant_id}${f.order_id}${f.payhere_amount}${f.payhere_currency}${f.status_code}${ph.secretHash}`);
    if (f.merchant_id !== ph.merchantId || f.md5sig !== sig) return c.text('bad signature', 400);
    const [order] = await db.select().from(paymentOrder).where(eq(paymentOrder.id, f.order_id));
    if (!order) return c.text('unknown order', 404);
    if (f.status_code !== '2') {
      if (Number(f.status_code) < 0 && order.status === 'pending') await db.update(paymentOrder).set({ status: 'failed' }).where(eq(paymentOrder.id, order.id));
      return c.text('ok');
    }
    if (f.payhere_currency !== 'LKR' || Number(f.payhere_amount) !== order.amount || !PAID_PLANS.includes(order.plan)) return c.text('amount mismatch', 400);
    await grant(db, { userId: order.userId, plan: order.plan, months: order.months, source: 'payhere', externalId: f.payment_id || order.id });
    await db.update(paymentOrder).set({ status: 'paid', paidAt: new Date() }).where(eq(paymentOrder.id, order.id));
    return c.text('ok');
  });

  return app;
}
