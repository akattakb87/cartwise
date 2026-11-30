import { one, q } from '../db';
import { runEvaluation } from '../evaluate';
import { slugify } from '../csv';
import { fromKrogerId, normalizeGtin } from '../gtin';
import { categoryFromPath, fetchBySkus, mapOffer, type BestBuyProduct } from './bestbuy';

async function bestBuyRetailerId(): Promise<string> {
  const r = await one<{ id: string }>(
    `INSERT INTO retailers (slug, name, data_basis) VALUES ('best-buy', 'Best Buy', 'Best Buy Products API (automated, hourly)')
     ON CONFLICT (slug) DO UPDATE SET data_basis = EXCLUDED.data_basis RETURNING id`);
  return r!.id;
}

async function recordOffer(productId: string, retailerId: string, p: BestBuyProduct): Promise<boolean> {
  const o = mapOffer(p);
  if (!o) return false;
  await q(
    `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, regular_price_cents, condition, seller,
       seller_approved, in_stock, exact_match, requires_coupon, offer_url, observed_at, source, note)
     VALUES ($1,$2,$3,$4,$5,$6,'Best Buy',true,$7,true,false,$8,now(),'automated','Best Buy API')`,
    [productId, retailerId, o.priceCents, o.shippingCents, o.regularPriceCents, o.condition, o.inStock, o.url]);
  if (p.image) await q(`UPDATE products SET image_url = $2 WHERE id = $1 AND image_url IS DISTINCT FROM $2`, [productId, p.image]);
  return true;
}

export type SyncResult = { products: number; observations: number; alertsSent: number; error?: string };

/** Pull current Best Buy data for every linked product, record price checks, then run alert rules. */
export async function syncBestBuy(): Promise<SyncResult> {
  const linked = await q<{ id: string; external_id: string }>(
    `SELECT id, external_id FROM products WHERE source = 'bestbuy' AND active AND external_id IS NOT NULL`);
  const log = await one<{ id: string }>(`INSERT INTO source_syncs (source, products) VALUES ('bestbuy', $1) RETURNING id`, [linked.length]);
  const result: SyncResult = { products: linked.length, observations: 0, alertsSent: 0 };
  try {
    if (linked.length) {
      const retailerId = await bestBuyRetailerId();
      const bySku = new Map(linked.map((p) => [p.external_id, p.id]));
      const touched = new Set<string>();
      for (const item of await fetchBySkus([...bySku.keys()])) {
        const productId = bySku.get(String(item.sku));
        if (productId && (await recordOffer(productId, retailerId, item))) { result.observations++; touched.add(productId); }
      }
      for (const id of touched) result.alertsSent += (await runEvaluation({ productId: id })).alertsSent;
    }
  } catch (e: any) {
    result.error = String(e?.message ?? e);
  }
  await q(`UPDATE source_syncs SET finished_at = now(), observations = $2, error = $3 WHERE id = $1`,
    [log!.id, result.observations, result.error ?? null]);
  return result;
}

/** Link a Best Buy SKU as a CartWise product and record its first price check. */
export async function addBestBuyProduct(sku: string, categoryOverride?: string): Promise<{ slug: string } | { error: string }> {
  const [p] = await fetchBySkus([sku]);
  if (!p) return { error: `Best Buy has no product with SKU ${sku}.` };
  const brand = (p.manufacturer || 'Best Buy').slice(0, 60);
  const model = (p.modelNumber || `SKU ${p.sku}`).slice(0, 80);
  const configuration = p.name.slice(0, 200);
  const category = slugify(categoryOverride || categoryFromPath(p.categoryPath)) || 'other';
  const slug = slugify(`${brand} ${model}`).slice(0, 100) || `bestbuy-${p.sku}`;
  const product = await one<{ id: string; slug: string }>(
    `INSERT INTO products (slug, brand, model, configuration, category, description, source, external_id, image_url, gtin)
     VALUES ($1,$2,$3,$4,$5,'', 'bestbuy', $6, $7, $8)
     ON CONFLICT (slug) DO UPDATE SET source = 'bestbuy', external_id = EXCLUDED.external_id, image_url = EXCLUDED.image_url,
       category = EXCLUDED.category, gtin = coalesce(products.gtin, EXCLUDED.gtin), active = true
     RETURNING id, slug`, [slug, brand, model, configuration, category, String(p.sku), p.image ?? null, normalizeGtin(p.upc)]);
  await recordOffer(product!.id, await bestBuyRetailerId(), p);
  await runEvaluation({ productId: product!.id });
  return { slug: product!.slug };
}

// ---------------------------------------------------------------------------
// eBay, Kroger and affiliate feeds: matched to products by GTIN (barcode).
// ---------------------------------------------------------------------------
import { ebayConfigured, ebayOfferForGtin } from './ebay';
import { krogerConfigured, krogerImage, krogerProductByGtin, mapKrogerProduct, krogerSearch, type KrogerProduct } from './kroger';
import { mapFeedRow, resolveColumns, streamFeed, type ColumnMap } from './feeds';
import { bestBuyConfigured } from './bestbuy';
import type { SourceOffer } from './common';

async function retailerId(slug: string, name: string, basis: string): Promise<string> {
  const r = await one<{ id: string }>(
    `INSERT INTO retailers (slug, name, data_basis) VALUES ($1,$2,$3)
     ON CONFLICT (slug) DO UPDATE SET data_basis = EXCLUDED.data_basis RETURNING id`, [slug, name, basis]);
  return r!.id;
}

async function saveOffer(productId: string, retailer: string, o: SourceOffer, note: string) {
  await q(
    `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, regular_price_cents, condition, seller,
       seller_approved, in_stock, exact_match, requires_coupon, offer_url, observed_at, source, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,false,$10,now(),'automated',$11)`,
    [productId, retailer, o.priceCents, o.shippingCents, o.regularPriceCents, o.condition, o.seller.slice(0, 200),
     o.sellerApproved, o.inStock, o.url, note]);
}

async function logStart(source: string, products: number) {
  return (await one<{ id: string }>(`INSERT INTO source_syncs (source, products) VALUES ($1, $2) RETURNING id`, [source, products]))!.id;
}
async function logEnd(id: string, observations: number, error?: string) {
  await q(`UPDATE source_syncs SET finished_at = now(), observations = $2, error = $3 WHERE id = $1`, [id, observations, error ?? null]);
}
async function evaluateTouched(ids: Iterable<string>) {
  let sent = 0;
  for (const id of ids) sent += (await runEvaluation({ productId: id })).alertsSent;
  return sent;
}

const withGtin = (limit: number) => q<{ id: string; gtin: string }>(
  `SELECT id, gtin FROM products WHERE active AND gtin IS NOT NULL ORDER BY created_at LIMIT $1`, [limit]);

/** eBay: one search per product barcode (quota-aware cap per run). */
export async function syncEbay(): Promise<SyncResult> {
  const products = await withGtin(Number(process.env.EBAY_MAX_PER_RUN || 500));
  const log = await logStart('ebay', products.length);
  const result: SyncResult = { products: products.length, observations: 0, alertsSent: 0 };
  const touched = new Set<string>();
  try {
    const rid = await retailerId('ebay', 'eBay', 'eBay Browse API (automated, every 3 hours)');
    for (const p of products) {
      const o = await ebayOfferForGtin(p.gtin);
      if (o) { await saveOffer(p.id, rid, o, 'eBay Browse API'); result.observations++; touched.add(p.id); }
    }
  } catch (e: any) { result.error = String(e?.message ?? e); }
  result.alertsSent = await evaluateTouched(touched);
  await logEnd(log, result.observations, result.error);
  return result;
}

/** Kroger: product-by-UPC lookups at the configured store. */
export async function syncKroger(): Promise<SyncResult> {
  const products = await withGtin(Number(process.env.KROGER_MAX_PER_RUN || 1500));
  const log = await logStart('kroger', products.length);
  const result: SyncResult = { products: products.length, observations: 0, alertsSent: 0 };
  const touched = new Set<string>();
  try {
    const rid = await retailerId('kroger', 'Kroger', `Kroger Products API, store ${process.env.KROGER_LOCATION_ID} (automated, every 6 hours)`);
    for (const p of products) {
      const kp = await krogerProductByGtin(p.gtin);
      const o = kp && mapKrogerProduct(kp);
      if (o) { await saveOffer(p.id, rid, o, 'Kroger API'); result.observations++; touched.add(p.id); }
    }
  } catch (e: any) { result.error = String(e?.message ?? e); }
  result.alertsSent = await evaluateTouched(touched);
  await logEnd(log, result.observations, result.error);
  return result;
}

/** Add a Kroger product (groceries) by its UPC from a search result. */
export async function addKrogerProduct(kp: KrogerProduct, category = 'grocery'): Promise<{ slug: string } | { error: string }> {
  const gtin = fromKrogerId(kp.upc ?? kp.productId);
  if (!gtin) return { error: 'This Kroger item has no valid UPC.' };
  const brand = (kp.brand || 'Kroger').slice(0, 60);
  const desc = (kp.description || kp.productId).slice(0, 200);
  const slug = slugify(`${brand} ${desc}`).slice(0, 100) || `kroger-${kp.productId}`;
  const product = await one<{ id: string; slug: string }>(
    `INSERT INTO products (slug, brand, model, configuration, category, description, image_url, gtin)
     VALUES ($1,$2,$3,$4,$5,'',$6,$7)
     ON CONFLICT (slug) DO UPDATE SET gtin = coalesce(products.gtin, EXCLUDED.gtin), active = true RETURNING id, slug`,
    [slug, brand, desc.slice(0, 80), desc, slugify(category) || 'grocery', krogerImage(kp), gtin]);
  const o = mapKrogerProduct(kp);
  if (o) {
    const rid = await retailerId('kroger', 'Kroger', `Kroger Products API, store ${process.env.KROGER_LOCATION_ID} (automated, every 6 hours)`);
    await saveOffer(product!.id, rid, o, 'Kroger API');
    await runEvaluation({ productId: product!.id });
  }
  return { slug: product!.slug };
}
export { krogerSearch };

/** One affiliate feed: stream it, keep the cheapest matching row per product, record price checks. */
export async function syncFeed(feedId: string): Promise<SyncResult & { rows: number; matched: number }> {
  const feed = await one(`SELECT * FROM affiliate_feeds WHERE id = $1`, [feedId]);
  if (!feed) throw new Error('Feed not found');
  const products = await q<{ id: string; gtin: string }>(`SELECT id, gtin FROM products WHERE active AND gtin IS NOT NULL`);
  const byGtin = new Map(products.map((p) => [p.gtin, p.id]));
  const log = await logStart(`feed:${feed.name}`.slice(0, 60), products.length);
  const result = { products: products.length, observations: 0, alertsSent: 0, rows: 0, matched: 0 } as SyncResult & { rows: number; matched: number };
  const best = new Map<string, SourceOffer>();
  let cols: ColumnMap | null = null;
  try {
    result.rows = await streamFeed(feed.url, (row) => {
      if (!cols) { cols = resolveColumns(row, feed.mapping ?? {}); if (cols.gtin < 0 || cols.priceAll.length === 0 || cols.url < 0) throw new Error('Feed is missing a barcode, price or link column. Set the column names under "Column overrides".'); return; }
      if (!byGtin.size) return false;
      const m = mapFeedRow(row, cols, feed.retailer_name);
      if (!m) return;
      const pid = byGtin.get(m.gtin);
      if (!pid) return;
      result.matched++;
      const cur = best.get(pid);
      const t = (o: SourceOffer) => o.priceCents + (o.shippingCents ?? 0);
      if (!cur || (m.offer.inStock && !cur.inStock) || (m.offer.inStock === cur.inStock && t(m.offer) < t(cur))) best.set(pid, m.offer);
    });
    result.rows = Math.max(0, result.rows - 1);
    const rid = await retailerId(slugify(feed.retailer_name), feed.retailer_name, `${feed.network} affiliate feed (automated, daily)`);
    for (const [pid, o] of best) { await saveOffer(pid, rid, o, `Feed: ${feed.name}`); result.observations++; }
  } catch (e: any) { result.error = String(e?.message ?? e); }
  result.alertsSent = await evaluateTouched(best.keys());
  const status = result.error ? `Error: ${result.error}` : `${result.rows} rows read, ${result.matched} matched your products, ${result.observations} price checks saved`;
  await q(`UPDATE affiliate_feeds SET last_run_at = now(), last_status = $2 WHERE id = $1`, [feedId, status]);
  await logEnd(log, result.observations, result.error);
  return result;
}

/**
 * Called hourly by the cron. Cadence per source (UTC hour): Best Buy every hour, eBay every 3 hours,
 * Kroger every 6 hours, affiliate feeds once a day at FEEDS_HOUR_UTC (default 9).
 */
export async function runScheduledSyncs(now = new Date()) {
  const h = now.getUTCHours();
  const out: Record<string, unknown> = {};
  const safe = async (name: string, fn: () => Promise<unknown>) => {
    try { out[name] = await fn(); } catch (e: any) { out[name] = { error: String(e?.message ?? e) }; }
  };
  if (bestBuyConfigured()) await safe('bestbuy', syncBestBuy);
  if (ebayConfigured() && h % 3 === 0) await safe('ebay', syncEbay);
  if (krogerConfigured() && h % 6 === 0) await safe('kroger', syncKroger);
  if (h === Number(process.env.FEEDS_HOUR_UTC ?? 9)) {
    for (const f of await q<{ id: string; name: string }>(`SELECT id, name FROM affiliate_feeds WHERE active`)) await safe(`feed:${f.name}`, () => syncFeed(f.id));
  }
  return out;
}
