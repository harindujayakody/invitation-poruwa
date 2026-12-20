# Store release checklist

Answers for the Google Play Console forms, and what the owners still need to do. Apple comes later (no iOS in-app purchases yet).

## Links the stores ask for

| Field | Value |
|---|---|
| Privacy policy | https://suba.lk/legal/privacy |
| Terms | https://suba.lk/legal/terms |
| Account deletion (web) | https://suba.lk: sign in, Profile › Delete my account |
| App ID | `lk.suba.app` (Android package and iOS bundle; can't be changed after the first upload) |

The legal pages are drafts. A lawyer must review them, and `CONTACT_EMAIL` in `apps/mobile/src/app/legal/[doc].tsx` must be a real, monitored inbox before submission. Tamil versions are still to come.

## Play data safety

Data is encrypted in transit (HTTPS). Members can ask for deletion in the app and on the web.

| Data type | Collected | Shared | Purpose | Optional |
|---|---|---|---|---|
| Phone number | Yes | No | Account, fraud prevention | No |
| Name, date of birth, gender | Yes | No | App functionality | No |
| Religion, mother tongue, marital status | Yes | No | App functionality (matching) | No |
| City, country, education, job, height, about | Yes | No | App functionality | Partly |
| Photos | Yes | No | App functionality | Yes |
| Messages in the app | Yes | No | App functionality, safety | Yes |
| Purchase history | Yes | No | App functionality | Yes |
| App interactions (views, interests, searches) | Yes | No | App functionality | No |

"Shared" means given to a third party for its own use. Payment processors (PayHere, Google Play) and the SMS provider act for us, so Play doesn't count them as sharing.

## Content rating and audience

- Category: Dating. Target audience: 18 and over only.
- IARC questionnaire: users can talk to each other; personal information is shared between users; no violence, gambling or drugs.
- The app has report and block on every profile and chat, scam warnings, moderation of every profile, and account deletion in the app.

## Reviewer access

Play review needs a working login. Use the test number set on `suba-api` (`TEST_PHONE_NUMBER` / `TEST_OTP`). Before submitting:

1. Give that account a complete, approved profile, plus a second approved profile it can match with.
2. Put the number and code in Play Console › App content › App access.
3. Remove `TEST_PHONE_NUMBER` and `TEST_OTP` before public launch, or keep them only for the reviewer account.

## Build and upload (Android)

Needs the company Play Console account and an Expo account.

```bash
npm install -g eas-cli
cd apps/mobile
eas login
eas init                       # links the project; writes extra.eas.projectId into app.json
eas build -p android --profile preview      # APK for testing on phones
eas build -p android --profile production   # AAB for Play
eas submit -p android --profile production  # uploads to the internal testing track
```

The first Play upload must be done by hand in Play Console so Google creates the app; `eas submit` needs a Play service account key after that.

## Still open before the store submission

- Google Play Billing for Gold and Platinum (the app says "coming soon" until then).
- An outside security test with no open high-risk findings (see `docs/PLAN.md`, sprint 8).
- Native speaker review of the Sinhala copy, Tamil translation.
