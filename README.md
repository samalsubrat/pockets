# Pocket: expense tracker PWA for India

Pocket is a fast, offline-first expense tracker. It uses INR and Indian digit grouping (₹1,23,456), and logging an entry takes under 5 seconds. You can install it on Android, iOS and desktop.

**Stack:** Next.js 16 (App Router, Cache Components, Turbopack) · TypeScript · Tailwind v4 · shadcn/ui (Radix) · Recharts · Prisma 7 + PostgreSQL · Auth.js v5 (email OTP + Google) · TanStack Query (persisted to IndexedDB) · Framer Motion · zod.

## Quick start

```bash
pnpm install                 # also runs `prisma generate`
cp .env.example .env         # fill in DATABASE_URL and AUTH_SECRET at minimum
npx auth secret              # writes AUTH_SECRET
pnpm db:migrate              # creates tables
pnpm dev                     # http://localhost:3000
```

No Postgres handy? `npx prisma dev -d` starts a local one. Put the printed `postgres://…:51214/…` TCP URL in `DATABASE_URL`. It is meant for one app server at a time.

In development without `SMTP_USER`/`SMTP_PASS`, the 6-digit sign-in code is **printed in the server console**.

| Script | What it does |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm test` | Unit tests for money, periods, SMS/CSV parsing, stats, suggestions, recurrence |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:migrate` / `pnpm db:deploy` | Prisma migrations (dev / production) |

## Environment

See `.env.example`. These are the optional pieces and what happens without them:

- **Google login:** `AUTH_GOOGLE_ID/SECRET`. The button only shows when both are set. The redirect URI is `/api/auth/callback/google`.
- **Email OTP (Gmail SMTP):** `SMTP_USER` (your Gmail address) + `SMTP_PASS` (a Google [App Password](https://myaccount.google.com/apppasswords), which needs 2-Step Verification). `EMAIL_FROM` is optional. Use `SMTP_HOST`/`SMTP_PORT` to point at another SMTP server. This is required in production. Gmail caps sending at about 500 emails a day.
- **Web Push:** generate keys with `npx web-push generate-vapid-keys` and set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. Without them, alerts still show as in-app cards.
- **Cron:** set `CRON_SECRET`. `vercel.json` schedules `/api/cron/recurring` daily and `/api/cron/reminders` hourly. Vercel Hobby only allows daily crons, so on Hobby use an external scheduler (e.g. GitHub Actions or cron-job.org) that calls the reminders endpoint hourly with `Authorization: Bearer $CRON_SECRET`. Recurring entries are also generated every time the app loads.

## How it works

### Data model (`prisma/schema.prisma`)
Money is stored as **integer paise** and dates as Postgres `DATE` (`YYYY-MM-DD`), so there are no float or timezone bugs. Tables: `User` (with preferences), Auth.js tables, `Category` (Expense / Income / Investment types, default and custom), `Transaction`, `RecurringRule`, `Budget` (per category per budget month), `MerchantRule`, `UserBadge`, `PushSubscription`, `AlertLog` (each notification is sent once) and `RateLimit`.

Investments are categories of type `INVESTMENT`: SIP, Stocks, Mutual Funds, FD, Gold, Crypto and Other. The 50/30/20 split per category lives in `src/lib/defaults.ts`.

### Offline-first writes
Every create, edit and delete goes into an **IndexedDB outbox** (`src/client/outbox.ts`) first. It is applied to the UI straight away and then synced to `POST /api/transactions/sync`. Transaction IDs are generated on the device, so retries are idempotent.
- The outbox flushes on save, when the app comes back online or into view, and through **Background Sync** in the service worker (`public/sw.js`, Chromium).
- Pending entries are overlaid on server data, so offline entries show up everywhere (dashboard, budgets, insights) at once.
- The last data loaded (TanStack Query cache) is kept in IndexedDB, so the app opens with data even when offline.

### Service worker (`public/sw.js`)
- Every screen is prerendered as a static app shell. After sign-in, all screens are pre-cached, so a cold start works offline.
- Pages are network-first with a cached fallback. Hashed static assets are cache-first. API GETs are network-first with a cache fallback.
- If an in-app navigation fails while offline, Next falls back to a full page load, which the cached shell serves.
- It also handles Push and notification clicks.

### Budget months
"Budget month starts on" (1st–28th) shifts every period calculation. With a start day of 25, "Dec 2026" runs from 25 Dec to 24 Jan.

### Smart entry
Category suggestions come from your merchant rules first, then your history ("Swiggy" → whatever you usually pick), then a built-in list of common Indian merchants. Recent-merchant chips fill in the merchant, category and typical (median) amount. When you change a category while editing, Pocket offers to remember it as a merchant rule.

### Security
- Every API route checks the session and scopes queries by `userId`. Category IDs are verified to belong to the user before writes.
- Input is validated with zod.
- Sign-in codes are 6 digits, expire in 10 minutes and are stored hashed by Auth.js. Both sending and verifying codes are rate-limited per email and per IP, backed by Postgres so the limits hold across serverless instances.
- Security headers are set in `next.config.ts`.
- Deleting an account cascades through every table.

## PWA checklist
- Manifest (`src/app/manifest.ts`): standalone, theme colour, 192/512 + maskable icons generated at build time (`src/app/icons/*`), and "Add expense" / "Add income" app shortcuts. On Android these appear when you long-press the home-screen icon.
- A custom install banner (`beforeinstallprompt`) on Android and desktop, and an "Add to Home Screen" instruction sheet in iOS Safari.
- Web Push for budget alerts (80% / 100%) and a daily reminder. On iOS, Push only works in the installed Home Screen app (16.4+); otherwise the app shows in-app nudges.
- Note: Lighthouse removed its separate PWA category in v12. The installability requirements it used to check (manifest, icons, service worker, offline start URL, HTTPS) are all met; check them in Chrome DevTools → Application.
