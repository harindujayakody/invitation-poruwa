# suba.lk Proposals: how we build it

Turns the product plan ("suba.lk Proposals — product plan", 19 Dec 2026) into work in this codebase. Read that plan for the why, the pricing and the gates. This page covers the how.

Proposals is a verified partner search for individuals and families. It lives inside this app: one account, one database, one design system. When a match becomes an engagement, both people move into a shared Planner workspace.

## Before sprint 1

These block both products, so they come first.

| Item | Why | Done when |
|---|---|---|
| Photo storage on Cloudflare R2 | `lib/storage.ts` still uploads to Supabase Storage, and that project is gone. Proposals depends on private photos and signed links. | Uploads and reads go through R2 signed URLs; no Supabase variables left in Coolify |
| Database backups | `suba-db` on Coolify has no backup schedule, and we already lost the Supabase data once. | Nightly backup to R2, and one test restore done |
| Remove Supabase leftovers | `NEXT_PUBLIC_SUPABASE_*` and `SUPABASE_SERVICE_ROLE_KEY` still sit in the app's env vars. | Removed from code and Coolify |

## Shared workspaces (sprints 1–3, with the Planner work)

Each invitation has a single `owner_id` today. The engagement hand-off, families helping with planning, and a shared guest list all need a workspace that several people belong to.

- `workspaces`: id, name, wedding date, created_at.
- `workspace_members`: workspace_id, user_id, role (`owner`, `editor`, `viewer`), invited_by.
- `invitations`, budgets and checklists get a `workspace_id`. Access checks move from "owner_id = me" to "I am a member with the right role".

Build this alongside Phase 2b (bookings, reviews, subscriptions in `phase-2.md`), not in sprint 10. It touches every Planner query, so it is cheaper before Proposals exists.

## Proposals, sprint by sprint

Sprint dates and gates follow the product plan. Each row lists what we build and what it reuses.

| Sprint | Build | Reuses |
|---|---|---|
| 4–5 Accounts and profiles | Roles next to `users.is_team` (`member`, `family_manager`, `vendor`, `admin`). Tables `profiles`, `profile_prompts`, `profile_photos` (original plus blurred copy), `preferences`. Family mode: `profiles.created_by` and `profiles.user_id` are separate, and a profile stays hidden until `confirmed_at` is set by the person's own account. | better-auth accounts, R2 storage |
| 6 Verification | Phone OTP and passkeys through better-auth's phone-number and passkey plugins. KYC provider for ID plus selfie; we store only pass or fail, the provider reference and the date, never the ID image. `verifications_kyc` table and a moderation queue at `/admin/review`; every decision goes into `audit_log`. A profile is visible only when phone, ID and human review have all passed. | `audit_log`, the vendor approval pattern (`published = false` until the team approves) |
| 7 Discovery | Search with Postgres filters and indexes on age, city, religion, language, education and profession. Saved searches. Daily matches: a SQL scoring job, run as a Coolify scheduled task each night, writes 5–10 rows per member into `daily_matches` with a short reason. | Coolify scheduled tasks |
| 8 Interests, chat, safety | `interests` (with note and status), `conversations`, `messages`, `reports`, `blocks`. Chat opens and photos unblur only after both accept. Messages are checked on the server for money, crypto, gift-card and early WhatsApp requests before they are saved; a match shows the warning in chat. Report and block on every profile and message. | Server Actions, `lib/rateLimit` |
| 9 Plans and alerts | Gold and Platinum as rows in the `subscriptions` table from Phase 2b, paid through PayHere. Feature checks read the active plan. Alerts by email first; web push next; WhatsApp Business last. | PayHere orders and webhook, Resend |
| 10 Hand-off | "We're engaged": both people confirm, their profiles close, and a new workspace opens with both as owners and the date, budget and checklist filled in. Parents who helped can be invited as viewers or editors. Outside security test. | Workspaces from sprints 1–3 |

## What we leave out until the beta shows we need it

| Plan item | Start with | Upgrade when |
|---|---|---|
| WebSocket chat service | Messages in Postgres; the open chat refreshes every few seconds | Members complain about delay, or polling load shows on the server |
| Meilisearch | Postgres filters and indexes | Search gets slow, well past the 1,000-profile beta gate |
| In-house video calls | A hosted video provider | Never, unless cost forces it |
| Video intro transcoding | P2: short uploads only, size and length checked on upload | Video intros ship |
| Encrypting messages at rest | Database disk encryption on the server | The security test or legal review asks for more |

## Code rules to update

- `AGENTS.md` allows client components only for the editor, seating, RSVP and the opening animation. Add chat, the profile editor and the verification steps.
- Every new table is filtered by the signed-in user. Add one Playwright test per table that signs in as user A and checks user B's rows can't be read.
- New dependencies, each with its reason: the R2 client (S3-compatible), `sharp` for blurred photos if Next.js doesn't already bring it, the KYC provider's SDK if it has one.
- PDPA: religion, ethnicity, health and ID data are special categories. Each such field shows why it is asked, is collected with explicit consent, and can be exported or deleted.

## Still to decide

- KYC provider with Sri Lankan NIC support, and its price per check. This decides whether verification can stay free.
- SMS provider for OTP to Sri Lankan and overseas numbers (for example Notify.lk or Dialog).
- The four owner decisions in the product plan: brand, caste field, KYC provider, and starting only after the Planner launch.

## Risks

- **Moderation can't keep up.** Cap daily sign-ups during the beta and run automated checks before human review.
- **A leak of sensitive profiles.** No ID images stored, owner-filtered queries with tests, outside security test before the beta.
- **The repo is public.** Keep member data, lead lists and real prices under test out of git.
