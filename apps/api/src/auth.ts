import { expo } from '@better-auth/expo';
import { phoneNumber as phoneSchema } from '@suba/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { phoneNumber } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';

import type { Db } from './db';
import * as schema from './db/schema';
import { sendOtp } from './sms';

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function createAuth(db: Db, send = sendOtp) {
  const testPhone = process.env.TEST_PHONE_NUMBER;
  const testOtp = process.env.TEST_OTP;

  async function sendOrFix(phone: string, code: string) {
    // shortcut: one test number signs in with a fixed code and gets no SMS, until an SMS provider is chosen.
    // Remove TEST_PHONE_NUMBER and TEST_OTP before launch. The library stores the code as `<code>:<attempts>`.
    if (testPhone && testOtp && phone === testPhone) {
      await db
        .update(schema.verification)
        .set({ value: `${testOtp}:0` })
        .where(eq(schema.verification.identifier, `phone-number-otp-${phone}`));
      return;
    }
    return send(phone, code);
  }

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    secret: process.env.BETTER_AUTH_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'dev-secret-not-for-production-use-0000'),
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    trustedOrigins: ['subalk://', 'http://localhost:8081', ...(process.env.TRUSTED_ORIGINS?.split(',') ?? [])],
    // Google sign-in is on only when its OAuth keys are set (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET).
    socialProviders: googleConfigured()
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' } }
      : {},
    user: {
      additionalFields: { role: { type: 'string', input: false, defaultValue: 'member' } },
    },
    plugins: [
      expo(),
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        phoneNumberValidator: (n) => phoneSchema.safeParse(n).success,
        sendOTP: ({ phoneNumber, code }) => sendOrFix(phoneNumber, code),
        // A phone account is created on the first verified code. The email is a placeholder; Google accounts get a real one.
        signUpOnVerification: {
          getTempEmail: (n) => `${n.replace('+', '')}@phone.suba.lk`,
          getTempName: () => '',
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
