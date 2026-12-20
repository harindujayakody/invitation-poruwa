# suba.lk matrimony app: plan

A verified partner search for Sri Lankans and their families, at home and abroad. One cross-platform app for iOS, Android and the web. Updated 20 Dec 2026 after the ads-model rethink (PR #21) and PR #23.

Positioning: Sri Lanka's trusted place to find a life partner. Every profile is checked by a person before anyone can see it.

## Principles

1. **Trust before reach.** Phone, ID and a human review before a profile is visible. A smaller, real community beats a big, fake one.
2. **Ads anyone can read, contact for members.** Browsing is open; last names, contacts and photos need an account, and photos also need both sides to agree.
3. **The person stays in control.** Photos stay private until both sides agree.
4. **Calm design.** Warm ivory, one deep maroon accent, soft gold only for verified badges. No swiping, streaks or countdowns.
5. **Sri Lankan by default.** Sinhala, Tamil and English everywhere. Respectful of every religion and community.
6. **Safe with sensitive data.** Store as little as possible: KYC results, never ID images. Export and delete on request.

## What the app does

Rethought on 20 Dec 2026: suba.lk is a marriage-proposal board. Anyone can browse; signing up unlocks names and contact; paying lets you post.

| Who | Can do |
|---|---|
| Guest (not signed in) | Browse and search every listed ad: first name, age, city, religion, language, marital status, education, job, height, caste if shown, description and prompts. Last name, email and photos are hidden. Can't message. |
| Free member (Google or suba.lk phone account) | Everything a guest can, plus last names and advertisers' emails without limit. Start chats with 5 people a day. Needs an approved profile to message; it is shown only to the people they write to. |
| Standard, LKR 500 a month | Post one ad (listed while the plan runs, after the ID check and moderation). Start chats with 25 people a day. |
| Premium, LKR 999 a month | Post one ad, featured at the top of browse and search. Unlimited chats. |

- **Photos** stay private. In a chat, each side chooses to share their photos; they are shown only when both have agreed. (Horoscopes were dropped on 20 Dec 2026.)
- **Safety:** report and block on every ad and chat, scam warnings in chat, a moderator reviews every ad and edit.
- **Payments:** PayHere on the web; Google Play billing in the Android app (later). Paid time is bought ahead and doesn't renew by itself.
- **Caste** is optional, picked from a list of popular Sri Lankan castes, and hidden on the ad unless the member chooses Show. The caste filter matches only ads that show it.
- **Suggestions:** at most 2 ads a day per active member, scored only from their own searches and the ads they opened on suba.lk, with one quiet push. Never repeated.
- **Notifications:** new messages (once per burst, never the text) and the daily suggestions.
- **Sample ads:** 30 made-up ads marked Sample fill the board until real ads arrive; they can't be messaged and are removed with one job.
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
| Suggestions | Daily scoring job as a Coolify scheduled task (09:00), writing `suggestion` | No extra service; Postgres filters cover search until well past 10,000 profiles |
| Payments | PayHere on the web (live); App Store and Google Play billing in the apps (to build) | See the risk below: store rules require store billing for digital subscriptions |
| Builds | EAS Build, EAS Submit, EAS Update for quick fixes | Store builds without Mac hardware for every developer |
| Analytics and errors | Firebase Analytics (app and web) and Crashlytics (app); API errors in Coolify logs | Free, and one console for both stores |
| Deep links | Android App Links and iOS Universal Links for suba.lk, proof files written at web build | Shared links open the app when installed |

## Data model (first cut)

- `users`, `sessions`, `accounts`, `verifications` (better-auth), plus `role` (`member`, `moderator`, `admin`).
- `profiles` (one per member; it is their ad once they pay): `status` (`draft`, `in_review`, `live`, `paused`, `closed`, `suspended`), first and last name, contact email, marital status, birth date, city, religion, mother tongue, caste and show_caste, education, profession, abroad, sample flag. Listed publicly only when live and the owner has Standard or Premium (samples are always listed).
- `profile_prompts`, `profile_photos` (original key, blurred key, review status).
- `saved_searches`, `search_history` (latest 20), `ad_views` (one per ad per day), `suggestions`, `push_tokens`.
- `kyc_checks`: provider, reference, result, checked_at. No ID images.
- `moderation_items`: what was reviewed, decision, moderator, reason.
- `conversations` (with each side's photo consent), `messages` (with scam flag), `reports`, `blocks`.
- `subscriptions`: plan (`standard`, `premium`), source (`app_store`, `play`, `payhere`), period; `payment_orders`.
- `consents`: accepted terms version.

Built so far through migration 0010; `profile_photos` comes in sprint 9.

Every query is filtered by the signed-in user. Each table gets an API test that user A can't read user B's rows.

## Build plan

Sprints 0 to 8 and the buffer were built ahead of the dates first planned, all on 20 December 2026, then the app was rethought as an ads board.

| Sprint | Build | State |
|---|---|---|
| 0 | Monorepo, CI, API and Postgres on Coolify, i18n, design tokens | Done (PR #4–#6) |
| 1–2 | Profiles and prompts | Done; photos moved to sprint 9 |
| 3 | ID check gate, moderation queue, badges | Done; real ID provider in sprint 10 |
| 4 | Search, filters, saved searches | Done |
| 5 | Chat with photo consent | Done |
| 6 | Safety: scam flags, report and block, account deletion | Done |
| 7 | PayHere on the web | Done |
| 8 | Store readiness: legal pages, privacy, age gate | Done |
| Buffer | Fixes, end-to-end tests | Done (PR #20) |
| Rethink | Ads model: public browsing, Standard and Premium, chat limits, sharing | Done (PR #21) |
| Discovery | First names, caste, samples, suggestions, push, Firebase, deep links, store-ready legal | Done (PR #23) |
| **9** | **Photos:** up to 6 per profile, uploaded to R2 behind signed URLs, seen by moderators, shown to others only when both sides share in a chat; horoscope removed | **In progress** |
| 10 | Providers: SMS for sign-in codes, ID check provider, Google Play and App Store billing; remove the test number | Needs the owners' choices and accounts |
| 11 | Store submission: EAS builds, TestFlight and Play internal testing, store listings, outside security test | Needs store accounts |
| Beta | Closed beta, 300 families, Colombo, Gampaha, Kandy first | 1,000 verified, under 1% reported fake |
| Launch | Public launch in both stores and on the web | 10,000 verified |

## Risks

| Risk | What we do |
|---|---|
| Store billing rules | Apple and Google require their own billing for digital subscriptions sold in the app. Price Standard and Premium with the store cut in mind; keep PayHere for the web. Confirm Sri Lanka's rules for Google Play before sprint 10. |
| Store review for dating and matchmaking apps | Report and block on every screen, moderation, 18+ rating, account deletion in the app, and a demo account for reviewers. |
| Fake profiles and romance scams | ID + selfie, human review, scam flags in chat, fast bans. |
| Empty feed at launch | 30 sample ads, invite-only beta by city; families recruit families. |
| Leak of sensitive data | No ID images stored, signed URLs only, owner-filtered queries with tests, outside security test. |
| Moderation can't keep up | Cap daily sign-ups in the beta; automatic pre-checks before human review. |

## Legal

- PDPA (No. 9 of 2022): religion, ethnicity, health and ID data are special categories. Explicit consent, a reason shown for each field, export and deletion, closed profiles deleted after a set period.
- 18+ only, checked against ID.
- Terms and community rules: honest marital status, no harassment, no money requests; a ban and appeal process.
- Overseas members bring their own privacy laws (GDPR in the UK and EU); check before marketing abroad.

## Decisions for the owners

Settled: the name suba.lk and the repo `harindujayakody/suba.lk`; pricing (Standard LKR 500, Premium LKR 999 a month); caste as an optional field the member chooses to show, with a filter; PayHere on the web.

Still open:

- **KYC provider:** must support Sri Lankan NIC; price per check decides if verification stays free. Get 2–3 quotes. Blocks sprint 10.
- **SMS provider** for sign-in codes to Sri Lankan and overseas numbers. Blocks sprint 10.
- **Store accounts:** Apple Developer Program and Google Play Console under the company, which needs a D-U-N-S number. Approval can take weeks. Blocks sprints 10 and 11.
- **Firebase project and EAS project** for analytics, crash reports and push.
- **Store prices** for Standard and Premium with the store cut included.
- **Reviews:** a native speaker for Sinhala (and Tamil when added), a lawyer for the legal pages.
