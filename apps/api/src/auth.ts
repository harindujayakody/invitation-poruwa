import { expo } from '@better-auth/expo';
import { phoneNumber as phoneSchema } from '@suba/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { phoneNumber } from 'better-auth/plugins';

import type { Db } from './db';
import * as schema from './db/schema';
import { sendOtp } from './sms';

export function createAuth(db: Db, send = sendOtp) {
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    secret: process.env.BETTER_AUTH_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'dev-secret-not-for-production-use-0000'),
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    trustedOrigins: ['subalk://', 'http://localhost:8081', ...(process.env.TRUSTED_ORIGINS?.split(',') ?? [])],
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
        sendOTP: ({ phoneNumber, code }) => send(phoneNumber, code),
        // Phone is the only sign-in, so the account is created on the first verified code. The email is a placeholder.
        signUpOnVerification: {
          getTempEmail: (n) => `${n.replace('+', '')}@phone.suba.lk`,
          getTempName: () => '',
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
