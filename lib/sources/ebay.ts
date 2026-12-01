// eBay Browse API (official, developer.ebay.com). Needs EBAY_CLIENT_ID + EBAY_CLIENT_SECRET (application keys).
// Search by UPC, NEW condition, Buy It Now (fixed price), shipped to the US, sorted by price + shipping.
import { clientCredentials, moneyToCents, throttle, type SourceOffer } from './common.ts';
import { toUpc12 } from '../gtin.ts';

const apiBase = () => (process.env.EBAY_API_BASE || 'https://api.ebay.com').replace(/\/$/, '');
export const ebayConfigured = () => Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
const minFeedbackPct = () => Number(process.env.EBAY_MIN_FEEDBACK_PCT || 98);
const minFeedbackScore = () => Number(process.env.EBAY_MIN_FEEDBACK_SCORE || 100);

const token = clientCredentials({
  tokenUrl: () => `${apiBase()}/identity/v1/oauth2/token`,
  id: () => process.env.EBAY_CLIENT_ID, secret: () => process.env.EBAY_CLIENT_SECRET,
  scope: 'https://api.ebay.com/oauth/api_scope',
});
const gap = throttle(250);

export type EbayItem = {
  itemId: string; title: string; price?: { value: string; currency: string };
  marketingPrice?: { originalPrice?: { value: string } };
  shippingOptions?: { shippingCostType?: string; shippingCost?: { value: string; currency?: string } }[];
  conditionId?: string; condition?: string; itemWebUrl?: string; itemAffiliateWebUrl?: string;
  image?: { imageUrl?: string };
  seller?: { username?: string; feedbackPercentage?: string; feedbackScore?: number };
};

/** Map one listing honestly: only FIXED shipping is known; CALCULATED or missing → unknown. */
export function mapEbayItem(it: EbayItem): SourceOffer | null {
  if (it.price?.currency && it.price.currency !== 'USD') return null;
  const price = moneyToCents(it.price?.value);
  const url = it.itemAffiliateWebUrl || it.itemWebUrl;
  if (!price || !url) return null;
  const ship = it.shippingOptions?.[0];
  const shipping = ship?.shippingCostType === 'FIXED' && ship.shippingCost ? moneyToCents(ship.shippingCost.value) : null;
  const orig = moneyToCents(it.marketingPrice?.originalPrice?.value);
  const pct = Number(it.seller?.feedbackPercentage ?? 0);
  const score = Number(it.seller?.feedbackScore ?? 0);
  return {
    priceCents: price, shippingCents: shipping, regularPriceCents: orig && orig > price ? orig : null,
    inStock: true, condition: it.conditionId === '1000' ? 'new' : 'used',
    seller: `eBay seller (${pct}% positive, ${score}+ ratings)`, // no usernames stored: CartWise keeps no eBay user data
    sellerApproved: pct >= minFeedbackPct() && score >= minFeedbackScore(),
    url,
  };
}

/** The best listing to record: cheapest trusted new offer with known shipping; else cheapest trusted one. */
export function pickEbayOffer(items: EbayItem[]): SourceOffer | null {
  const offers = items.map(mapEbayItem).filter((o): o is SourceOffer => !!o && o.condition === 'new' && o.sellerApproved);
  const total = (o: SourceOffer) => o.priceCents + (o.shippingCents ?? 0);
  const known = offers.filter((o) => o.shippingCents !== null).sort((a, b) => total(a) - total(b));
  if (known.length) return known[0];
  return offers.sort((a, b) => a.priceCents - b.priceCents)[0] ?? null;
}

async function browse(params: Record<string, string>): Promise<EbayItem[]> {
  await gap();
  const headers: Record<string, string> = { Authorization: `Bearer ${await token()}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' };
  if (process.env.EBAY_AFFILIATE_CAMPAIGN_ID) headers['X-EBAY-C-ENDUSERCTX'] = `affiliateCampaignId=${process.env.EBAY_AFFILIATE_CAMPAIGN_ID}`;
  const qs = new URLSearchParams({
    ...params, limit: '50', sort: 'price',
    filter: 'conditions:{NEW},buyingOptions:{FIXED_PRICE},deliveryCountry:US,priceCurrency:USD',
  });
  const res = await fetch(`${apiBase()}/buy/browse/v1/item_summary/search?${qs}`, { headers, cache: 'no-store' });
  if (res.status === 429) throw new Error('eBay API rate limit reached (HTTP 429).');
  if (!res.ok) throw new Error(`eBay API HTTP ${res.status}`);
  return (await res.json()).itemSummaries ?? [];
}

/** eBay's gtin filter takes UPCs; EAN-only products are skipped rather than guessed. */
export async function ebayOfferForGtin(gtin14: string): Promise<SourceOffer | null> {
  const upc = toUpc12(gtin14);
  if (!upc) return null;
  return pickEbayOffer(await browse({ gtin: upc }));
}

export async function ebayKeywordPreview(q: string): Promise<EbayItem[]> {
  return browse({ q: q.slice(0, 100) });
}
