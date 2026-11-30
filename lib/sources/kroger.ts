// Kroger Products API (official, developer.kroger.com). Needs KROGER_CLIENT_ID, KROGER_CLIENT_SECRET, KROGER_LOCATION_ID.
// Prices are for one Kroger store (the configured location), for pickup / in-store, so shipping is $0 and labeled that way.
import { clientCredentials, throttle, type SourceOffer } from './common.ts';
import { toKrogerIds } from '../gtin.ts';

const apiBase = () => (process.env.KROGER_API_BASE || 'https://api.kroger.com/v1').replace(/\/$/, '');
export const krogerConfigured = () => Boolean(process.env.KROGER_CLIENT_ID && process.env.KROGER_CLIENT_SECRET && process.env.KROGER_LOCATION_ID);
const token = clientCredentials({
  tokenUrl: () => `${apiBase()}/connect/oauth2/token`,
  id: () => process.env.KROGER_CLIENT_ID, secret: () => process.env.KROGER_CLIENT_SECRET, scope: 'product.compact',
});
const gap = throttle(150);

export type KrogerProduct = {
  productId: string; upc?: string; brand?: string; description?: string; productPageURI?: string;
  items?: { price?: { regular?: number; promo?: number }; inventory?: { stockLevel?: string };
    fulfillment?: { curbside?: boolean; delivery?: boolean; instore?: boolean; shiptohome?: boolean } }[];
  images?: { perspective?: string; default?: boolean; sizes?: { size?: string; url?: string }[] }[];
};

export function mapKrogerProduct(p: KrogerProduct): SourceOffer | null {
  const item = p.items?.[0];
  const regular = item?.price?.regular ? Math.round(item.price.regular * 100) : null;
  const promo = item?.price?.promo ? Math.round(item.price.promo * 100) : null;
  const price = promo && regular && promo < regular ? promo : regular ?? promo;
  if (!price) return null; // Kroger returns no price for some items/locations
  const f = item?.fulfillment ?? {};
  const available = (f.instore || f.curbside) && item?.inventory?.stockLevel !== 'TEMPORARILY_OUT_OF_STOCK';
  return {
    priceCents: price, shippingCents: 0,
    regularPriceCents: promo && regular && promo < regular ? regular : null,
    inStock: Boolean(available), condition: 'new',
    seller: `Kroger store ${process.env.KROGER_LOCATION_ID ?? ''} (pickup / in-store price)`.trim(),
    sellerApproved: true,
    url: p.productPageURI ? `https://www.kroger.com${p.productPageURI}` : `https://www.kroger.com/p/${p.productId}`,
  };
}

export function krogerImage(p: KrogerProduct): string | null {
  const img = p.images?.find((i) => i.perspective === 'front') ?? p.images?.[0];
  return img?.sizes?.find((s) => s.size === 'large')?.url ?? img?.sizes?.[0]?.url ?? null;
}

async function get(path: string, params: Record<string, string>): Promise<any | null> {
  await gap();
  const qs = new URLSearchParams({ ...params, 'filter.locationId': process.env.KROGER_LOCATION_ID ?? '' });
  const res = await fetch(`${apiBase()}${path}?${qs}`, { headers: { Authorization: `Bearer ${await token()}`, Accept: 'application/json' }, cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Kroger API HTTP ${res.status}`);
  return res.json();
}

export async function krogerProductByGtin(gtin14: string): Promise<KrogerProduct | null> {
  for (const id of toKrogerIds(gtin14)) {
    const j = await get(`/products/${id}`, {});
    if (j?.data) return j.data;
  }
  return null;
}

export async function krogerSearch(term: string): Promise<KrogerProduct[]> {
  const j = await get('/products', { 'filter.term': term.slice(0, 60), 'filter.limit': '20' });
  return j?.data ?? [];
}
