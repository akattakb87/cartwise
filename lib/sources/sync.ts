import { one, q } from '../db';
import { runEvaluation } from '../evaluate';
import { slugify } from '../csv';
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
    `INSERT INTO products (slug, brand, model, configuration, category, description, source, external_id, image_url)
     VALUES ($1,$2,$3,$4,$5,'', 'bestbuy', $6, $7)
     ON CONFLICT (slug) DO UPDATE SET source = 'bestbuy', external_id = EXCLUDED.external_id, image_url = EXCLUDED.image_url,
       category = EXCLUDED.category, active = true
     RETURNING id, slug`, [slug, brand, model, configuration, category, String(p.sku), p.image ?? null]);
  await recordOffer(product!.id, await bestBuyRetailerId(), p);
  await runEvaluation({ productId: product!.id });
  return { slug: product!.slug };
}
