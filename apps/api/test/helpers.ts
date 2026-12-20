import { CONSENT_VERSION } from '@suba/shared';
import { eq } from 'drizzle-orm';
import { expect } from 'vitest';

import { createApp } from '../src/app';
import { createAuth } from '../src/auth';
import { grant } from '../src/billing';
import { createDb } from '../src/db';
import { profile, user } from '../src/db/schema';
import { migrate } from '../src/db/migrate';

export const BASE = {
  displayName: 'Member',
  gender: 'man',
  birthDate: '1995-03-01',
  city: 'Kandy',
  religion: 'buddhist',
  motherTongue: 'sinhala',
  maritalStatus: 'never_married',
  contactEmail: 'member@example.com',
  prompts: [],
};

export async function makeApp() {
  const sent = new Map<string, string>();
  const db = createDb('');
  await migrate(db, '');
  const app = createApp(createAuth(db, async (phone, code) => void sent.set(phone, code)), db);

  const call = (method: string, path: string, body?: unknown, cookie?: string) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: 'http://localhost:8081', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function signIn(phone: string, agree = true) {
    expect((await call('POST', '/api/auth/phone-number/send-otp', { phoneNumber: phone })).status).toBe(200);
    const res = await call('POST', '/api/auth/phone-number/verify', { phoneNumber: phone, code: sent.get(phone) });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie')!.split(';')[0];
    if (agree) expect((await call('POST', '/api/me/consent', { version: CONSENT_VERSION }, cookie)).status).toBe(200);
    return cookie;
  }

  // A signed-in member with a profile. `live` approves it; a plan makes it a listed ad.
  async function member(phone: string, p: Record<string, unknown> = {}, o: { live?: boolean; plan?: 'standard' | 'premium' } = {}) {
    const c = await signIn(phone);
    const res = await call('PUT', '/api/profiles/me', { ...BASE, ...p }, c);
    expect(res.status).toBe(201);
    const [u] = await db.select().from(user).where(eq(user.phoneNumber, phone));
    const [row] = o.live === false ? await db.select().from(profile).where(eq(profile.userId, u.id)) : await db.update(profile).set({ status: 'live' }).where(eq(profile.userId, u.id)).returning();
    if (o.plan) await grant(db, { userId: u.id, plan: o.plan, months: 1, source: 'payhere', externalId: `test-${phone}` });
    return { c, id: row.id, userId: u.id };
  }

  // Status code and JSON body in one go.
  const json = async (method: string, path: string, cookie?: string, body?: unknown) => {
    const r = await call(method, path, body, cookie);
    return { status: r.status, body: await r.json() };
  };

  return { app, db, sent, call, signIn, member, json };
}
