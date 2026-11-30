export function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
}

export const STALE_HOURS = Number(process.env.STALE_HOURS || 26);

/** Shown to users wherever a price appears. Must describe how prices are really checked. */
export const CHECK_CADENCE =
  process.env.CHECK_CADENCE_TEXT ||
  (process.env.BESTBUY_API_KEY
    ? 'Best Buy prices update automatically about every hour from Best Buy\u2019s official API. Other retailers are checked by hand about once a day. Prices can change between checks.'
    : 'During the pilot, prices are checked by hand on the retailer site about once a day. This is not continuous live monitoring.');

/**
 * Optional sale-event banner, e.g. SALE_EVENT="Black Friday" or "Prime Day".
 * Leave unset the rest of the year: the site works year-round without it.
 */
export const SALE_EVENT = (process.env.SALE_EVENT || '').trim().slice(0, 40);
export const SALE_EVENT_NOTE = (process.env.SALE_EVENT_NOTE || '').trim().slice(0, 160);

export const emailIsLive = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/**
 * Dev convenience: show verification links on screen when no email provider is configured.
 * Never set EMAIL_DEV_LINKS on a public deployment: it lets anyone confirm any address.
 */
export const showDevLinks = () =>
  !emailIsLive() && (process.env.NODE_ENV !== 'production' || process.env.EMAIL_DEV_LINKS === '1');
