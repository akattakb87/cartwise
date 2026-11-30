# CartWise

**Year-round deal finder.** Shoppers browse a product list, add what they plan to buy, and see the **best verified deal** for each item: the lowest price plus shipping, before tax, across the retailers CartWise checks. Only offers confirmed as the exact model, new, in stock, with known shipping and recently checked count. If they want it cheaper, one email confirmation sets alerts for the whole list.

Live: https://cartwiseapp.dev · US/USD · prices checked by hand during the pilot (bulk CSV import for volume).

**Sale events:** set `SALE_EVENT` (e.g. `Black Friday`, `Prime Day`, `Back to School`) and optionally `SALE_EVENT_NOTE` in Vercel to show a banner on the deals page during that event. Remove them afterwards; nothing else changes.

### Live prices: official APIs and affiliate feeds only, no scraping
CartWise never scrapes retailer websites; most retailers' terms forbid it. Every automatic price comes from an official source, and products are matched across sources by **barcode** (UPC/EAN, stored as a 14-digit GTIN on `products.gtin`). Set up everything in `/admin/sources` and `/admin/feeds`.

| Source | Env vars | Cadence | Matching | Notes |
|---|---|---|---|---|
| Best Buy Products API | `BESTBUY_API_KEY` | hourly | SKU (added in admin; UPC saved as barcode) | key needs a company/domain email |
| eBay Browse API | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` (+ optional `EBAY_AFFILIATE_CAMPAIGN_ID`) | every 3 h | barcode → new, Buy It Now, US, sellers ≥98% & 100+ ratings | calculated shipping is stored as unknown, never a deal |
| Kroger Products API | `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`, `KROGER_LOCATION_ID` | every 6 h | barcode → Kroger product ID | prices for one store, labeled pickup/in-store |
| Affiliate feeds (Impact for Walmart and Target, CJ, Awin, Rakuten, Google format) | feed URL entered in `/admin/feeds` | daily at `FEEDS_HOUR_UTC` | barcode column in the feed | streams CSV/TSV/pipe, gzip OK; cheapest in-stock row per product; unknown stock or shipping isn't a deal |
| Amazon Creators API | not built | — | — | needs an Associates account with 10 sales in 30 days; PA-API retired May 2026 |

The hourly cron (`/api/cron/evaluate`) runs each due source, then the alert rules. Sync history is in `source_syncs`. The site footer discloses affiliate links, and the "checked" text names which sources are automatic.

### Deal-finder pages
| Area | What it does |
|---|---|
| `/` | Deals catalog: category chips, search, sort (biggest % off, lowest price, name). Each card shows the best verified total, retailer, shipping, % below the retailer's own listed regular price, and when it was checked |
| `/list` | The shopper's list (kept in a cookie, no account): best deal per item, savings vs the next retailer, a total, "Go to deal" links, and **Watch my list**, one email for alerts on every item (targets default to $1 below today's best) |
| `/go/[observationId]` | Records a deal click, then redirects to the retailer |
| `/admin/import` | Bulk CSV import of products and price checks. All-or-nothing, with errors listed by line; runs alert rules after import |

**Best deal** (`bestDeal` in `lib/rules.ts`): use the newest check per retailer, keep offers that pass the same trust checks as alerts (`trustCheck`), then pick the lowest price + shipping (on ties, the most recently checked). "% off" is shown only when the listing itself shows a higher regular price; CartWise never invents reference prices or price history.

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

## Deploy to AWS EC2 (recommended)

Everything runs on one instance with Docker Compose. You get the app, Postgres 16 with a persistent volume, Caddy for automatic HTTPS, and a cron container that re-checks every watch daily at 15:00 UTC.

1. **Launch an instance.** Amazon Linux 2023 or Ubuntu 24.04, size t3.small or larger, with 20 GB of disk. A t3.micro works too, because the setup script adds swap, but the first build is slow.
2. **Security group.** Allow inbound 22 (SSH) from your IP only, plus 80 and 443 from anywhere.
3. **Optional, needed for HTTPS:** attach an Elastic IP, then create a DNS A record such as `cartwise.yourdomain.com` that points to it.
4. **On the instance:**
   ```bash
   sudo dnf install -y git        # Ubuntu: sudo apt-get install -y git
   git clone https://github.com/<you>/cartwise.git && cd cartwise
   DOMAIN=cartwise.yourdomain.com ./scripts/ec2-setup.sh   # or just ./scripts/ec2-setup.sh for http://<public-ip>
   ```
   The script installs Docker, generates `.env` with random secrets, prints your admin password, and starts the stack. The database migration runs automatically each time the app starts.
5. **Turn on real email.** Add `RESEND_API_KEY` and `EMAIL_FROM` to `.env`, then run `sudo docker compose up -d`. Until then, emails are logged in `/admin/alerts`. That's fine for a demo but not for user tests.

Day-to-day commands:

```bash
git pull && sudo docker compose up -d --build                  # deploy an update
sudo docker compose logs -f app                                # app logs
sudo docker compose exec app node scripts/seed.mjs             # optional example products
sudo docker compose exec db pg_dump -U cartwise cartwise > backup.sql   # backup
```

Use HTTPS (set `DOMAIN`) for real users. Without a domain the site runs over plain HTTP on the IP, and sign-in cookies aren't marked secure.

## Deploy to Vercel (alternative)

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

Next.js 15 (App Router, server actions, standalone output), PostgreSQL through `pg`, Resend over its HTTP API, Docker Compose with Caddy on EC2 (or Vercel with Vercel Cron). No other runtime dependencies.
