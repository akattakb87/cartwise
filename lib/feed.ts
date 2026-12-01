// Deals feed + coupons: queries shared by the public pages and admin.
import { one, q } from './db';

export type DealRow = {
  id: string; slug: string; title: string; description: string; category: string; url: string; image_url: string | null;
  price_cents: number | null; regular_price_cents: number | null; shipping_note: string; coupon_code: string | null;
  is_freebie: boolean; source: 'editor' | 'auto'; product_id: string | null; observation_id: string | null;
  status: string; is_example: boolean; posted_at: Date; expires_at: Date | null; updated_at: Date;
  retailer_name: string; retailer_slug: string; clicks_48h: number; observed_at: Date | null; product_slug: string | null;
};

export type CouponRow = {
  id: string; title: string; code: string | null; description: string; url: string; verified_at: Date | null;
  expires_at: Date | null; status: string; is_example: boolean; created_at: Date; retailer_name: string; retailer_slug: string; clicks: number;
};

export type FeedTab = 'hot' | 'new' | 'free';

export function pctOff(price: number | null, regular: number | null): number | null {
  if (price === null || !regular || regular <= price) return null;
  const p = Math.round((1 - price / regular) * 100);
  return p >= 1 ? p : null;
}

const LIVE = `d.status = 'published' AND (d.expires_at IS NULL OR d.expires_at > now())`;

const DEAL_SELECT = `
  SELECT d.*, r.name AS retailer_name, r.slug AS retailer_slug, o.observed_at, p.slug AS product_slug,
         (SELECT count(*)::int FROM outbound_clicks c WHERE c.deal_id = d.id AND c.created_at > now() - interval '48 hours') AS clicks_48h
  FROM deals d JOIN retailers r ON r.id = d.retailer_id
  LEFT JOIN observations o ON o.id = d.observation_id
  LEFT JOIN products p ON p.id = d.product_id`;

/**
 * Hot = recent clicks and discount, decayed by age (in hours). Simple and transparent:
 * (1 + clicks in last 48h + %off/20) / (hours since posted + 2)^1.3
 */
const HOT_ORDER = `(1 + clicks_48h + coalesce(CASE WHEN d.regular_price_cents > d.price_cents
    THEN 100.0 * (1 - d.price_cents::float / d.regular_price_cents) END, 0) / 20)
  / power(extract(epoch FROM now() - d.posted_at) / 3600 + 2, 1.3) DESC`;

export async function listDeals(opts: { tab?: FeedTab; category?: string; retailerSlug?: string; search?: string; limit?: number; offset?: number } = {}): Promise<DealRow[]> {
  const where = [LIVE]; const params: unknown[] = [];
  if (opts.tab === 'free') where.push(`(d.is_freebie OR d.price_cents = 0)`);
  if (opts.category) { params.push(opts.category); where.push(`d.category = $${params.length}`); }
  if (opts.retailerSlug) { params.push(opts.retailerSlug); where.push(`r.slug = $${params.length}`); }
  if (opts.search) { params.push(`%${opts.search.toLowerCase()}%`); where.push(`lower(d.title || ' ' || r.name || ' ' || d.category) LIKE $${params.length}`); }
  params.push(Math.min(opts.limit ?? 30, 100), opts.offset ?? 0);
  const order = opts.tab === 'hot' ? HOT_ORDER : 'd.posted_at DESC';
  return q<DealRow>(`SELECT * FROM (${DEAL_SELECT} WHERE ${where.join(' AND ')}) d ORDER BY ${order}, d.posted_at DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
}

export async function getDeal(slug: string): Promise<DealRow | null> {
  return one<DealRow>(`${DEAL_SELECT} WHERE d.slug = $1 AND d.status <> 'draft'`, [slug]);
}

export async function relatedDeals(d: DealRow, limit = 4): Promise<DealRow[]> {
  return q<DealRow>(`SELECT * FROM (${DEAL_SELECT} WHERE ${LIVE} AND d.id <> $1 AND (d.category = $2 OR d.retailer_id = (SELECT retailer_id FROM deals WHERE id = $1))) d
    ORDER BY d.posted_at DESC LIMIT $3`, [d.id, d.category, limit]);
}

export async function listCoupons(opts: { retailerSlug?: string; limit?: number } = {}): Promise<CouponRow[]> {
  const params: unknown[] = []; const where = [`c.status = 'published'`, `(c.expires_at IS NULL OR c.expires_at > now())`];
  if (opts.retailerSlug) { params.push(opts.retailerSlug); where.push(`r.slug = $${params.length}`); }
  params.push(opts.limit ?? 60);
  return q<CouponRow>(`SELECT c.*, r.name AS retailer_name, r.slug AS retailer_slug,
      (SELECT count(*)::int FROM outbound_clicks oc WHERE oc.coupon_id = c.id) AS clicks
    FROM coupons c JOIN retailers r ON r.id = c.retailer_id WHERE ${where.join(' AND ')}
    ORDER BY c.verified_at DESC NULLS LAST, c.created_at DESC LIMIT $${params.length}`, params);
}

export async function storesWithCounts(): Promise<{ slug: string; name: string; website_url: string | null; deals: number; coupons: number; is_example: boolean }[]> {
  return q(`SELECT r.slug, r.name, r.website_url, r.is_example,
      (SELECT count(*)::int FROM deals d WHERE d.retailer_id = r.id AND ${LIVE}) AS deals,
      (SELECT count(*)::int FROM coupons c WHERE c.retailer_id = r.id AND c.status = 'published' AND (c.expires_at IS NULL OR c.expires_at > now())) AS coupons
    FROM retailers r ORDER BY r.is_example, r.name`);
}

export async function dealCategories(): Promise<{ category: string; n: number }[]> {
  return q(`SELECT d.category, count(*)::int AS n FROM deals d WHERE ${LIVE} GROUP BY d.category ORDER BY count(*) DESC, d.category`);
}

export function dealSlug(title: string): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'deal';
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}
