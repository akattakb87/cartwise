// Best Buy Products API (official, https://developer.bestbuy.com). Requires BESTBUY_API_KEY.
// Limits per Best Buy's terms: 5 calls/second, 50,000/day. Exceeding returns HTTP 403 (same as a bad key).
// No scraping: every price here comes from Best Buy's own API.

export const BESTBUY_FIELDS = [
  'sku', 'upc', 'name', 'manufacturer', 'modelNumber', 'salePrice', 'regularPrice', 'onSale', 'freeShipping',
  'shippingCost', 'onlineAvailability', 'condition', 'url', 'image', 'categoryPath.name',
].join(',');

export type BestBuyProduct = {
  sku: number; upc?: string | null; name: string; manufacturer?: string | null; modelNumber?: string | null;
  salePrice?: number | null; regularPrice?: number | null; onSale?: boolean;
  freeShipping?: boolean; shippingCost?: number | string | null; onlineAvailability?: boolean;
  condition?: string | null; url?: string | null; image?: string | null;
  categoryPath?: { name: string }[];
};

/** What CartWise stores as a price check. Unknowns stay unknown so the trust rules can hold them back. */
export type MappedOffer = {
  sku: string; priceCents: number; shippingCents: number | null; regularPriceCents: number | null;
  inStock: boolean; condition: 'new' | 'renewed' | 'used'; url: string;
};

const cents = (d: unknown): number | null =>
  typeof d === 'number' && Number.isFinite(d) && d >= 0 ? Math.round(d * 100) : null;

export function mapCondition(c: string | null | undefined): 'new' | 'renewed' | 'used' {
  const x = (c ?? 'new').toLowerCase();
  if (x.includes('refurb')) return 'renewed';
  if (x.includes('pre-owned') || x.includes('used') || x.includes('open')) return 'used';
  return 'new';
}

/** Map one API product to a price check, or null when there's no usable price. */
export function mapOffer(p: BestBuyProduct): MappedOffer | null {
  const price = cents(p.salePrice);
  if (!price || !p.url) return null;
  // Shipping: free → 0; a positive numeric cost → that cost; anything else → unknown (never counts as a deal).
  const shipNum = typeof p.shippingCost === 'string' && p.shippingCost.trim() !== '' ? Number(p.shippingCost) : p.shippingCost;
  const shipping = p.freeShipping ? 0 : typeof shipNum === 'number' && shipNum > 0 ? cents(shipNum) : null;
  const regular = cents(p.regularPrice);
  return {
    sku: String(p.sku), priceCents: price, shippingCents: shipping,
    regularPriceCents: regular && regular > price ? regular : null,
    inStock: p.onlineAvailability === true, condition: mapCondition(p.condition), url: p.url,
  };
}

/** A sensible CartWise category from Best Buy's category path (most specific name). */
export function categoryFromPath(path: { name: string }[] | undefined): string {
  const last = path?.length ? path[path.length - 1].name : 'other';
  return last.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'other';
}

export function bestBuyConfigured() {
  return Boolean(process.env.BESTBUY_API_KEY);
}

const base = () => (process.env.BESTBUY_API_BASE || 'https://api.bestbuy.com/v1').replace(/\/$/, '');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;

async function call(path: string, params: Record<string, string>): Promise<any> {
  const key = process.env.BESTBUY_API_KEY;
  if (!key) throw new Error('BESTBUY_API_KEY is not set');
  const wait = lastCall + 250 - Date.now(); // stay under 5 calls/second
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  const qs = new URLSearchParams({ ...params, format: 'json', apiKey: key });
  const res = await fetch(`${base()}${path}?${qs}`, { cache: 'no-store' });
  if (res.status === 403) throw new Error('Best Buy API returned 403: the key is invalid or the call limit was exceeded.');
  if (!res.ok) throw new Error(`Best Buy API HTTP ${res.status}`);
  return res.json();
}

/** Keyword search (new condition only). */
export async function searchBestBuy(query: string, pageSize = 20): Promise<BestBuyProduct[]> {
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 6)
    .map((t) => `search=${encodeURIComponent(t.replace(/[()&|=]/g, ''))}`);
  if (!terms.length) return [];
  const data = await call(`/products(${terms.join('&')}&condition=new)`, { show: BESTBUY_FIELDS, pageSize: String(pageSize) });
  return data.products ?? [];
}

/** Fetch current data for many SKUs, 100 per request. */
export async function fetchBySkus(skus: string[]): Promise<BestBuyProduct[]> {
  const clean = [...new Set(skus.filter((s) => /^\d{4,10}$/.test(s)))];
  const out: BestBuyProduct[] = [];
  for (let i = 0; i < clean.length; i += 100) {
    const batch = clean.slice(i, i + 100);
    const data = await call(`/products(sku in(${batch.join(',')}))`, { show: BESTBUY_FIELDS, pageSize: '100' });
    out.push(...(data.products ?? []));
  }
  return out;
}
