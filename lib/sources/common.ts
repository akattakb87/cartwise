// Shared bits for official-API price sources.

export type SourceOffer = {
  priceCents: number;
  shippingCents: number | null;      // null = unknown → never counts as a deal
  regularPriceCents: number | null;  // only when the source shows a higher regular/original price
  inStock: boolean;
  condition: 'new' | 'renewed' | 'used';
  seller: string;
  sellerApproved: boolean;
  url: string;
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Simple per-source spacing between calls (e.g. 250 ms = 4 calls/second). */
export function throttle(minGapMs: number) {
  let last = 0;
  return async () => {
    const wait = last + minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
  };
}

/** OAuth client-credentials token with in-memory caching (eBay, Kroger). */
export function clientCredentials(opts: { tokenUrl: () => string; id: () => string | undefined; secret: () => string | undefined; scope: string }) {
  let cached: { token: string; exp: number } | null = null;
  return async (): Promise<string> => {
    if (cached && cached.exp > Date.now() + 60_000) return cached.token;
    const id = opts.id(), secret = opts.secret();
    if (!id || !secret) throw new Error('API credentials are not set');
    const res = await fetch(opts.tokenUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: opts.scope }),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Token request failed: HTTP ${res.status}`);
    const j = await res.json();
    cached = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 1800) * 1000 };
    return cached.token;
  };
}

/** "$1,299.99", "1299.99 USD", 1299.99 → cents. */
export function moneyToCents(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  if (typeof v !== 'string') return null;
  const m = v.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Math.round(parseFloat(m[1]) * 100) : null;
}
