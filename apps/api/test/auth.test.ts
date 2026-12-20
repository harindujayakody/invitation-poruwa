import { beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createAuth } from '../src/auth';
import { createDb } from '../src/db';
import { migrate } from '../src/db/migrate';

const sent = new Map<string, string>();
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const db = createDb('');
  await migrate(db, '');
  app = createApp(createAuth(db, async (phone, code) => void sent.set(phone, code)));
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:8081', ...headers }, body: JSON.stringify(body) });

async function signIn(phone: string) {
  expect((await post('/api/auth/phone-number/send-otp', { phoneNumber: phone })).status).toBe(200);
  const res = await post('/api/auth/phone-number/verify', { phoneNumber: phone, code: sent.get(phone) });
  expect(res.status).toBe(200);
  return res.headers.get('set-cookie')!.split(';')[0];
}

describe('phone sign-in', () => {
  it('rejects a malformed number', async () => {
    expect((await post('/api/auth/phone-number/send-otp', { phoneNumber: '0771234567' })).status).toBe(400);
  });

  it('rejects a wrong code', async () => {
    await post('/api/auth/phone-number/send-otp', { phoneNumber: '+94770000001' });
    const wrong = sent.get('+94770000001') === '000000' ? '111111' : '000000';
    expect((await post('/api/auth/phone-number/verify', { phoneNumber: '+94770000001', code: wrong })).status).toBe(400);
  });

  it('creates the account on the first code and returns the member', async () => {
    const cookie = await signIn('+94771234567');
    const me = await app.request('/api/me', { headers: { cookie } });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ phoneNumber: '+94771234567', role: 'member' });
  });

  it('signs the same number into the same account', async () => {
    const a = await (await app.request('/api/me', { headers: { cookie: await signIn('+447700900123') } })).json();
    const b = await (await app.request('/api/me', { headers: { cookie: await signIn('+447700900123') } })).json();
    expect(a.id).toBe(b.id);
  });

  it('refuses /api/me without a session', async () => {
    expect((await app.request('/api/me')).status).toBe(401);
  });
});
