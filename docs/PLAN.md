# suba.lk matrimony app: plan

A verified partner search for Sri Lankans and their families, at home and abroad. One cross-platform app for iOS, Android and the web. Draft, 20 Dec 2026.

Positioning: Sri Lanka's trusted place to find a life partner. Every profile is checked by a person before anyone can see it.

## Principles

1. **Trust before reach.** Phone, ID and a human review before a profile is visible. A smaller, real community beats a big, fake one.
2. **Ads anyone can read, contact for members.** Browsing is open; names, contacts, photos and horoscope need an account, and photos and horoscope also need both sides to agree.
3. **The person stays in control.** Photos and horoscope stay private until both sides agree.
4. **Calm design.** Warm ivory, one deep maroon accent, soft gold only for verified badges. No swiping, streaks or countdowns.
5. **Sri Lankan by default.** Sinhala, Tamil and English everywhere. Porondam optional. Respectful of every religion and community.
6. **Safe with sensitive data.** Store as little as possible: KYC results, never ID images. Export and delete on request.

## What the app does

Rethought on 20 Dec 2026: suba.lk is a marriage-proposal board. Anyone can browse; signing up unlocks names and contact; paying lets you post.

| Who | Can do |
|---|---|
| Guest (not signed in) | Browse and search every listed ad: age, city, religion, language, marital status, education, job, height, description and prompts. Name, email, photos and horoscope are hidden. Can't message. |
| Free member (Google or suba.lk phone account) | Everything a guest can, plus names and advertisers' emails without limit. Start chats with 5 people a day. Needs an approved profile to message; it is shown only to the people they write to. |
| Standard, LKR 500 a month | Post one ad (listed while the plan runs, after the ID check and moderation). Start chats with 25 people a day. |
| Premium, LKR 999 a month | Post one ad, featured at the top of browse and search. Unlimited chats. |

- **Photos and horoscope** stay private. In a chat, each side chooses to share their photos and their horoscope; each is shown only when both have agreed.
- **Safety:** report and block on every ad and chat, scam warnings in chat, a moderator reviews every ad and edit.
- **Payments:** PayHere on the web; Google Play billing in the Android app (later). Paid time is bought ahead and doesn't renew by itself.
- **Removed for now:** interests, daily matches, family-made profiles, Gold and Platinum (who viewed you, incognito, boosts).

## Stack

One TypeScript monorepo, npm workspaces:

```
apps/mobile    Expo app: iOS, Android and web from one codebase
apps/api       API server on Coolify
packages/shared  Zod schemas and types used by both
```

| Part | Choice | Why |
|---|---|---|
| App | Expo (latest SDK), Expo Router, TypeScript strict | One codebase for three platforms; the team already writes React and TS |
| Styling | NativeWind (Tailwind for React Native) with design tokens | The team knows Tailwind; tokens keep the calm look consistent |
| Languages | i18next + expo-localization; Noto Sans Sinhala and Noto Sans Tamil via expo-font | si, ta, en from day one; no letter-spacing on Sinhala or Tamil |
| API | Hono on Node, Drizzle + Postgres, Zod on every input | Small, fast, typed end to end; same Postgres + Drizzle knowledge as before |
| Auth | better-auth with its Expo plugin and phone-number (OTP) plugin; passkeys later | Sessions that work on native and web; OTP is the main sign-in in Sri Lanka |
| Database | Postgres 17 on Coolify, nightly backups to R2 with a tested restore | We own it; Supabase went away with our data once |
| Photos | Cloudflare R2, signed upload and read URLs; blurred copy made on upload with sharp | Private photos must never have public URLs |
| Chat | Messages in Postgres; app refreshes the open chat every few seconds and gets push for new messages | Enough for the beta; move to WebSockets if it feels slow |
| Push | Expo Notifications | One API for iOS and Android |
| Matching | Nightly SQL scoring job as a Coolify scheduled task, writing `daily_matches` | No extra service; Postgres filters cover search until well past 10,000 profiles |
| Payments | App Store and Google Play billing in the apps (through RevenueCat); PayHere on the web | See the risk below: store rules require store billing for digital subscriptions |
| Builds | EAS Build, EAS Submit, EAS Update for quick fixes | Store builds without Mac hardware for every developer |
| Errors | Sentry for app and API | Same quality bar as before |

## Data model (first cut)

- `users`, `sessions`, `accounts`, `verifications` (better-auth), plus `role` (`member`, `family_manager`, `moderator`, `admin`).
- `profiles` (one per member; it is their ad once they pay): `status` (`draft`, `in_review`, `live`, `paused`, `closed`, `suspended`), contact email, marital status, birth date, city, religion, languages, education, profession, abroad. Listed publicly only when live and the owner has Standard or Premium.
- `profile_prompts`, `profile_photos` (original key, blurred key, review status).
- `preferences`: what the person is looking for.
- `kyc_checks`: provider, reference, result, checked_at. No ID images.
- `moderation_items`: what was reviewed, decision, moderator, reason.
- `conversations` (with each side's photo and horoscope consent), `messages` (with scam flag), `reports`, `blocks`.
- `subscriptions`: plan, source (`app_store`, `play`, `payhere`), period, status.
- `audit_log`: every moderation and admin action.

Every query is filtered by the signed-in user. Each table gets an API test that user A can't read user B's rows.

## Build plan

Two owner-developers, two-week sprints from 4 January 2027. Moderators join for the beta.

| Sprint | Dates | Build | Done when |
|---|---|---|---|
| 0 | 4–15 Jan | Monorepo, CI (lint, typecheck, tests), API on Coolify, Postgres with backups, EAS dev builds, i18n, design tokens, new AGENTS.md | A dev build signs in with phone OTP on iOS, Android and web |
| 1–2 | 18 Jan–12 Feb | Profiles, prompts, photos on R2 with blur, family mode | A family-made profile stays hidden until the person confirms it |
| 3 | 15–26 Feb | KYC provider, moderation queue (admin screens in the web build), badges | A profile goes live only after the ID check and human review |
| 4 | 1–12 Mar | Search, filters, saved searches, nightly daily-matches job | Test members get daily matches with reasons |
| 5 | 15–26 Mar | Interests, mutual reveal, chat, push notifications | Two test members match, unblur and chat |
| 6 | 29 Mar–9 Apr | Safety: scam flags, report and block, privacy controls, account deletion in the app | Reports reach the queue; flagged words show the warning |
| 7 | 12–23 Apr | Gold and Platinum: RevenueCat in the apps, PayHere on the web | A sandbox purchase unlocks features on each platform |
| 8 | 26 Apr–7 May | Store readiness: privacy labels, age rating, terms and community rules in 3 languages, outside security test | Builds pass TestFlight and Play internal review; no open high-risk findings |
| Buffer | 10–21 May | Fixes | End-to-end tests green |
| Beta | Jun–Jul | Closed beta, 300 families, Colombo, Gampaha, Kandy first | 1,000 verified, under 1% reported fake |
| Launch | Aug–Sep | Public launch in both stores and on the web | 10,000 verified |

## Risks

| Risk | What we do |
|---|---|
| Store billing rules | Apple and Google require their own billing for digital subscriptions sold in the app. Price Gold and Platinum with the store cut in mind; keep PayHere for the web. Confirm Sri Lanka's rules for Google Play before sprint 7. |
| Store review for dating and matchmaking apps | Report and block on every screen, moderation, 18+ rating, account deletion in the app, and a demo account for reviewers. |
| Fake profiles and romance scams | ID + selfie, human review, scam flags in chat, fast bans. |
| Empty feed at launch | Invite-only beta by city; families recruit families. |
| Leak of sensitive data | No ID images stored, signed URLs only, owner-filtered queries with tests, outside security test. |
| Moderation can't keep up | Cap daily sign-ups in the beta; automatic pre-checks before human review. |

## Legal

- PDPA (No. 9 of 2022): religion, ethnicity, health and ID data are special categories. Explicit consent, a reason shown for each field, export and deletion, closed profiles deleted after a set period.
- 18+ only, checked against ID.
- Terms and community rules: honest marital status, no harassment, no money requests; a ban and appeal process.
- Overseas members bring their own privacy laws (GDPR in the UK and EU); check before marketing abroad.

## Decisions for the owners

- **Name and domain:** keep suba.lk? Rename the GitHub repo from `invitation-poruwa`.
- **KYC provider:** must support Sri Lankan NIC and have a React Native SDK; price per check decides if verification stays free. Get 2–3 quotes.
- **SMS provider** for OTP to Sri Lankan and overseas numbers.
- **Caste field:** recommendation: not a search filter; at most optional free text the member chooses to show.
- **Store accounts:** Apple Developer Program and Google Play Console under the company, which needs a D-U-N-S number. Start now; approval can take weeks.
- **Pricing** with store fees included.
- **The old invitation site:** when to take down suba.infiax.dev and the empty `suba-db`, or reuse that database for the new API.
