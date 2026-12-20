import { CONSENT_VERSION } from '@suba/shared';
import { expect } from 'vitest';

import { createApp } from '../src/app';
import { createAuth } from '../src/auth';
import { createDb } from '../src/db';
import { migrate } from '../src/db/migrate';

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

  return { app, db, sent, call, signIn };
}
