# suba.lk

Matrimony app for Sri Lankans. Product plan: `docs/PLAN.md`.

## Layout

npm workspaces, one lockfile at the root. Run `npm install` from the root only.

- `apps/mobile`: Expo app for iOS, Android and web. Its own rules are in `apps/mobile/AGENTS.md`.
- `apps/api`: Hono API with better-auth (phone OTP) and Drizzle on Postgres.
- `packages/shared`: Zod schemas and helpers used by both. Import as `@suba/shared`.

## Run locally

```bash
npm run dev --workspace @suba/api      # API on :3000; codes print as [otp] lines
npm run web --workspace suba-mobile    # app on :8081
```

Without `DATABASE_URL` the API uses an in-memory PGlite database, so data resets when the API restarts.

## Checks

Run before every PR: `npm run typecheck`, `npm run lint`, `npm test`. CI runs the same.

## Database

Edit `apps/api/src/db/schema.ts`, then `npm run db:generate --workspace @suba/api`. Never edit a migration that has been merged.
Migrations run when the API starts.

## Rules

- Every API query is filtered by the signed-in user. Each new table gets a test that user A can't read user B's rows.
- Never store ID images; keep KYC results only.
- Photos go to R2 behind signed URLs; never public URLs.
- Every user-facing string goes in `apps/mobile/src/locales` (en and si; ta to come). Sinhala copy needs a native speaker's review.
- Never commit `.env` files, member data, or the proposals PDF.
