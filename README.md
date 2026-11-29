# CartWise

You pick the exact product you already want and set the most you'll pay, including shipping. CartWise emails you once when a verified offer meets that target.

This is the buildathon MVP: robot vacuums, US/USD, a small catalog, up to two retailers, and prices checked by hand during the pilot.

## What's in the app

| Area | What it does |
|---|---|
| `/` | Catalog of supported products, each with its lowest confirmed total and when it was last checked |
| `/products/[slug]` | The latest checked offers, plus the watch form: target incl. shipping before tax, email, and a checkbox confirming the exact model and configuration |
| `/check-email`, `/verify` | Email confirmation. A button press confirms, so link scanners can't verify an address on someone's behalf |
| `/watches` | Your watches with the latest offers and why each one does or doesn't qualify. Change target, pause, resume, delete, sign out |
| `/signin` | Passwordless sign-in link for returning users |
| `/unsubscribe` | Linked from every alert. Stops all email and pauses every watch |
| `/how-it-works` | Plain-language alert rules and how often prices are checked |
| `/r/[alertId]` | Records that the alert's offer was opened, then redirects to the retailer |
| `/admin` | Pilot metrics, price-check freshness, and counts of alert-engine decisions |
| `/admin/observations` | Record a verified price check. Saving runs the alert rules for that product right away |
| `/admin/catalog` | Add products (brand, model, exact configuration) and retailers |
| `/admin/alerts` | Every alert, plus the email log with a rendered preview of each email |
| `/admin/tests` | User-test log (task → hesitation → change → retest), downloadable as Markdown for the submission |
| `/api/cron/evaluate` | Daily re-check of all watches, triggered by Vercel Cron |

## Alert rules (`lib/rules.ts`)

The rule is: if anything is in doubt, don't alert. For each retailer, only its most recent price check counts. An offer qualifies only if all of these hold:

1. The check is fresh: within `STALE_HOURS`, default 26.
2. It's in stock.
3. The listing is confirmed as the exact model and configuration.
4. Shipping is known.
5. The condition matches (new).
6. The seller is approved.
7. The price doesn't depend on a coupon.
8. Price + shipping, before tax, is at or below the target.

Once an alert goes out, there's no repeat unless the total drops below the last alerted total. Changing the target starts fresh. A conditional database update guards against duplicates when two runs overlap. If an email fails, the claim is released so the next run retries.

Every decision is logged in `evaluations`. The admin page shows how often each suppression rule fired.

## Honesty safeguards (from the deck)

- Every place a price appears shows when it was checked. The checking cadence is stated as manual checks, never as live monitoring (`CHECK_CADENCE_TEXT`).
- Anything marked as example data is labeled **Example** in the UI, and alerts built from it say **EXAMPLE ALERT** in the email.
- The app doesn't show price history, "lowest ever" claims, savings guarantees or automatic checkout.

## Run locally

```bash
cp .env.example .env.local      # set DATABASE_URL (any Postgres 14+)
npm install
npm run db:migrate
npm run db:seed                 # optional: two clearly labeled example products
npm run dev                     # http://localhost:3000, admin at /admin
npm test                        # alert-rule unit tests
```

If `RESEND_API_KEY` isn't set, emails are logged in `/admin/alerts` instead of sent. In dev, the check-email page also shows the confirmation link so you can click through.

## Deploy to Vercel

1. Push this folder to a GitHub repo and import it in Vercel.
2. In the Vercel project, open **Storage** and add **Neon** (Postgres) from the Marketplace. That sets `DATABASE_URL` for you.
3. Add these environment variables:
   - `ADMIN_PASSWORD`
   - `CRON_SECRET`: a long random string
   - `RESEND_API_KEY` and `EMAIL_FROM`: create a free Resend account and verify a sending domain
   - `APP_URL`: optional, your production URL
4. Deploy. The `vercel-build` script runs the database migration before building. `vercel.json` schedules the daily re-check at 15:00 UTC.
5. Optionally, `DATABASE_URL=... npm run db:seed` loads the example products for demos. Hide them in `/admin/catalog` before real users arrive.

Never set `EMAIL_DEV_LINKS` on a public deployment.

## Running the pilot

1. **Catalog.** In `/admin/catalog`, add the 3–5 robot-vacuum models your test shoppers are actually considering, with the exact configuration. Add your one or two retailers.
2. **Price checks.** Once a day, open each listing and record it in `/admin/observations`. Untick "exact match" or "in stock", or tick "shipping unknown", whenever that's true. The app will refuse to alert on it, which is the intended behavior.
3. **Tests.** Watch 3–5 shoppers create a watch without coaching. Log each hesitation in `/admin/tests`, ship a fix, retest, and record the result.
4. **Evidence.** Download the Markdown log. `/admin` has the counts for your deck: verified watches, real alerts delivered, offers opened. Example alerts are counted separately.

## Not built yet (by design)

- **Automated price fetching.** Add it only once you've confirmed a permitted data source. Write a job that inserts rows into `observations` with `source = 'automated'`; the alert engine doesn't change.
- AI shortlists, multiple categories, deal scoring, and a share link with referral tracking (product pages are already public and shareable).

## Stack

Next.js 15 (App Router, server actions), PostgreSQL through `pg`, Resend over its HTTP API, and Vercel Cron. No other runtime dependencies.
