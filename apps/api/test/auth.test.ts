import { beforeAll, describe, expect, it } from 'vitest';

import { makeApp } from './helpers';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => (t = await makeApp()));

const post = (path: string, body: unknown) => t.call('POST', path, body);
const signIn = (phone: string) => t.signIn(phone);
const sent = { get: (p: string) => t.sent.get(p) };
const app = { request: (path: string, init?: { headers?: Record<string, string> }) => t.app.request(path, init) };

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

describe('test number', () => {
  it('signs in with the fixed code and sends no SMS; other numbers still get random codes', async () => {
    process.env.TEST_PHONE_NUMBER = '+94712345678';
    process.env.TEST_OTP = '123456';
    try {
      const t2 = await makeApp();
      expect((await t2.call('POST', '/api/auth/phone-number/send-otp', { phoneNumber: '+94712345678' })).status).toBe(200);
      expect(t2.sent.has('+94712345678')).toBe(false);
      expect((await t2.call('POST', '/api/auth/phone-number/verify', { phoneNumber: '+94712345678', code: '123456' })).status).toBe(200);

      await t2.call('POST', '/api/auth/phone-number/send-otp', { phoneNumber: '+94712345679' });
      expect(t2.sent.get('+94712345679')).toMatch(/^\d{6}$/);
      if (t2.sent.get('+94712345679') !== '123456') {
        expect((await t2.call('POST', '/api/auth/phone-number/verify', { phoneNumber: '+94712345679', code: '123456' })).status).toBe(400);
      }
    } finally {
      delete process.env.TEST_PHONE_NUMBER;
      delete process.env.TEST_OTP;
    }
  });
});
