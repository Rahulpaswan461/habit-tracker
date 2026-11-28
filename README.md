# Zenith — Habit & Activity Tracker

A habit tracker for iOS and Android that forgives bad days. Streak shields and
a 24-hour recovery window keep one missed day from wiping out weeks of work.
Steps fill in automatically from Apple Health or Health Connect.

Built from the "Zenith Habit & Activity Tracker" Stitch designs.

| | |
|---|---|
| Mobile | Expo SDK 58 · React Native 0.88 · Expo Router · expo-sqlite (offline-first) |
| API | Node 20+ · Fastify 5 · Supabase (Auth + REST API only, no direct DB connection) |
| Shared | `@zenith/core` — types, Zod schemas, streak & shield engine, analytics |

## Docs

- [Product requirements](docs/PRODUCT_REQUIREMENTS.md): features, retention design, scope
- [Architecture](docs/ARCHITECTURE.md): system diagram, data model, sync protocol, streak rules
- [Tech stack](docs/TECH_STACK.md): every library and why
- [Security guidelines](docs/SECURITY.md): auth, tokens, data protection, review checklist
- [API reference](docs/API.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Going to production](docs/PRODUCTION.md): every service, key and where it goes
- [Project map](docs/STRUCTURE.md): colour, type, components from Stitch

## Run it locally

Needs Node 20+. For Android: Android Studio with an emulator. For iOS: Xcode.

```bash
npm install
```

**1. API** — needs `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `apps/api/.env` and the tables from `supabase/schema.sql` (see [docs/SETUP.md](docs/SETUP.md)):

```bash
npm run dev:api
```

**2. Mobile** — Expo Go works for everything except Health step sync. Fastest: `npm run dev:mobile` and scan the QR code with Expo Go (SDK 58). For Health, use a development build:

```bash
cd apps/mobile && npx expo run:android
```

```bash
cd apps/mobile && npx expo run:ios
```

After the first build, start Metro only:

```bash
npm run dev:mobile
```

The Android emulator reaches the API at `10.0.2.2:4000`; the iOS simulator at
`localhost:4000`. For a real phone set `EXPO_PUBLIC_API_URL` in
`apps/mobile/.env.local` to your computer's LAN address.

## Tests

```bash
npm test
```

- `packages/core`: streak, shield, recovery and analytics rules.
- `apps/api`: auth flows, token rotation and reuse detection, rate limits, sync
  ownership, last-write-wins, paging, account deletion. The real `supabase/schema.sql`
  runs in in-memory Postgres; Supabase Auth is faked; the Supabase client is tested with a fake fetch.

```bash
npm run typecheck
```

## Configure database, Google and email

Follow [docs/SETUP.md](docs/SETUP.md): run `supabase/schema.sql`, set the email template, optional SMTP and Google — all inside Supabase.

## Ship it

- API: `docker build -f apps/api/Dockerfile .` and deploy (Fly.io, Render,
  Railway). Required env in production: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
- App: `npx eas-cli@latest build --profile production` then
  `npx eas-cli@latest submit`. Set the production API URL in `apps/mobile/eas.json`.
- Google Play requires a Health Connect declaration in the Play Console before
  release; App Store review needs the HealthKit usage text (already in `app.json`).
