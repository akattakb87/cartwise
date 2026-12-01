'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { parseDollars } from '@/lib/rules';
import { runEvaluation } from '@/lib/evaluate';
import { normalizeGtin } from '@/lib/gtin';

import { headers } from 'next/headers';

// Server actions can be invoked from any route, so each one checks admin auth itself
// (middleware only guards /admin page requests).
async function requireAdmin() {
  const password = process.env.ADMIN_PASSWORD;
  const h = (await headers()).get('authorization') ?? '';
  const decoded = h.startsWith('Basic ') ? atob(h.slice(6)) : '';
  if (!password || decoded.slice(decoded.indexOf(':') + 1) !== password) throw new Error('Not authorized');
}
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const b = (f: FormData, k: string) => f.get(k) === 'on';
const slugify = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function addProduct(f: FormData) {
  await requireAdmin();
  const brand = s(f, 'brand'), model = s(f, 'model'), configuration = s(f, 'configuration');
  if (!brand || !model || !configuration) redirect('/admin/catalog?error=product');
  const category = slugify(s(f, 'category') || 'other');
  const gtin = s(f, 'gtin') ? normalizeGtin(s(f, 'gtin')) : null;
  if (s(f, 'gtin') && !gtin) redirect('/admin/catalog?error=gtin');
  await q(`INSERT INTO products (slug, brand, model, configuration, description, is_example, category, gtin)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (slug) DO NOTHING`,
    [slugify(`${brand} ${model} ${configuration}`), brand, model, configuration, s(f, 'description'), b(f, 'is_example'), category, gtin]);
  revalidatePath('/admin/catalog');
}

export async function setGtin(f: FormData) {
  await requireAdmin();
  const raw = s(f, 'gtin');
  const gtin = raw ? normalizeGtin(raw) : null;
  if (raw && !gtin) redirect('/admin/catalog?error=gtin');
  await q(`UPDATE products SET gtin = $2 WHERE id = $1`, [s(f, 'id'), gtin]);
  revalidatePath('/admin/catalog');
}

export async function toggleProduct(f: FormData) {
  await requireAdmin();
  await q(`UPDATE products SET active = NOT active WHERE id = $1`, [s(f, 'id')]);
  revalidatePath('/admin/catalog');
}

export async function addRetailer(f: FormData) {
  await requireAdmin();
  const name = s(f, 'name');
  if (!name) redirect('/admin/catalog?error=retailer');
  await q(`INSERT INTO retailers (slug, name, data_basis, is_example) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING`,
    [slugify(name), name, s(f, 'data_basis') || 'manual', b(f, 'is_example')]);
  revalidatePath('/admin/catalog');
}

export async function addObservation(f: FormData) {
  await requireAdmin();
  const price = parseDollars(s(f, 'price'));
  const shippingUnknown = b(f, 'shipping_unknown');
  const shipping = shippingUnknown ? null : parseDollars(s(f, 'shipping') || '0');
  const regular = s(f, 'regular_price') ? parseDollars(s(f, 'regular_price')) : null;
  if (s(f, 'regular_price') && !regular) redirect('/admin/observations?error=1');
  const url = s(f, 'offer_url');
  if (!price || (!shippingUnknown && shipping === null) || !/^https?:\/\//.test(url)) redirect('/admin/observations?error=1');
  let observedAt = new Date();
  if (!b(f, 'now')) {
    const raw = s(f, 'observed_at');
    const d = new Date(raw.endsWith('Z') ? raw : raw + 'Z'); // entered as UTC
    if (isNaN(d.getTime())) redirect('/admin/observations?error=1');
    observedAt = d;
  }
  const productId = s(f, 'product_id');
  const [retailer] = await q(`SELECT is_example FROM retailers WHERE id = $1`, [s(f, 'retailer_id')]);
  const [product] = await q(`SELECT is_example FROM products WHERE id = $1`, [productId]);
  if (!retailer || !product) redirect('/admin/observations?error=1');
  await q(
    `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, condition, seller, seller_approved,
       in_stock, exact_match, requires_coupon, offer_url, observed_at, source, is_example, note, regular_price_cents)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'manual',$13,$14,$15)`,
    [productId, s(f, 'retailer_id'), price, shipping, s(f, 'condition') || 'new', s(f, 'seller'), b(f, 'seller_approved'),
     b(f, 'in_stock'), b(f, 'exact_match'), b(f, 'requires_coupon'), url, observedAt,
     retailer.is_example || product.is_example || b(f, 'is_example'), s(f, 'note'), regular]);
  const r = await runEvaluation({ productId });
  redirect(`/admin/observations?checked=${r.watchesChecked}&sent=${r.alertsSent}&failed=${r.alertsFailed}`);
}

export async function runAll() {
  await requireAdmin();
  const r = await runEvaluation();
  redirect(`/admin/observations?checked=${r.watchesChecked}&sent=${r.alertsSent}&failed=${r.alertsFailed}`);
}

export async function addTest(f: FormData) {
  await requireAdmin();
  if (!s(f, 'participant') || !s(f, 'task')) redirect('/admin/tests?error=1');
  const unaided = s(f, 'completed_unaided');
  await q(`INSERT INTO test_log (participant, task, hesitation, change_made, retest_result, completed_unaided)
           VALUES ($1,$2,$3,$4,$5,$6)`,
    [s(f, 'participant'), s(f, 'task'), s(f, 'hesitation'), s(f, 'change_made'), s(f, 'retest_result'),
     unaided === 'yes' ? true : unaided === 'no' ? false : null]);
  revalidatePath('/admin/tests');
}

export async function updateTest(f: FormData) {
  await requireAdmin();
  await q(`UPDATE test_log SET change_made = $2, retest_result = $3 WHERE id = $1`, [s(f, 'id'), s(f, 'change_made'), s(f, 'retest_result')]);
  revalidatePath('/admin/tests');
}

export async function deleteTest(f: FormData) {
  await requireAdmin();
  await q(`DELETE FROM test_log WHERE id = $1`, [s(f, 'id')]);
  revalidatePath('/admin/tests');
}

// ---- Automated sources (official retailer APIs) ----
import { addBestBuyProduct, syncBestBuy } from '@/lib/sources/sync';

export async function addFromBestBuy(f: FormData) {
  await requireAdmin();
  const sku = s(f, 'sku');
  if (!/^\d{4,10}$/.test(sku)) redirect('/admin/sources?error=sku');
  const res = await addBestBuyProduct(sku, s(f, 'category') || undefined);
  const back = new URLSearchParams({ q: s(f, 'q') });
  if ('error' in res) back.set('error', res.error); else back.set('added', res.slug);
  redirect(`/admin/sources?${back}`);
}

export async function syncBestBuyNow() {
  await requireAdmin();
  const r = await syncBestBuy();
  const back = new URLSearchParams({ synced: `${r.observations}/${r.products}`, alerts: String(r.alertsSent) });
  if (r.error) back.set('error', r.error);
  redirect(`/admin/sources?${back}`);
}

import { syncEbay, syncKroger, syncFeed, addKrogerProduct, krogerSearch } from '@/lib/sources/sync';

export async function runEbayNow() {
  await requireAdmin();
  const r = await syncEbay();
  redirect(`/admin/sources?ran=ebay&saved=${r.observations}&of=${r.products}&alerts=${r.alertsSent}${r.error ? `&error=${encodeURIComponent(r.error)}` : ''}#ebay`);
}

export async function runKrogerNow() {
  await requireAdmin();
  const r = await syncKroger();
  redirect(`/admin/sources?ran=kroger&saved=${r.observations}&of=${r.products}&alerts=${r.alertsSent}${r.error ? `&error=${encodeURIComponent(r.error)}` : ''}#kroger`);
}

export async function addFromKroger(f: FormData) {
  await requireAdmin();
  const term = s(f, 'kq');
  const hit = (await krogerSearch(term)).find((p) => p.productId === s(f, 'productId'));
  if (!hit) redirect(`/admin/sources?kq=${encodeURIComponent(term)}&kerror=notfound#kroger`);
  const res = await addKrogerProduct(hit!, s(f, 'category') || 'grocery');
  if ('error' in res) redirect(`/admin/sources?kq=${encodeURIComponent(term)}&kerror=${encodeURIComponent(res.error)}#kroger`);
  redirect(`/admin/sources?kq=${encodeURIComponent(term)}&kadded=${'slug' in res ? res.slug : ''}#kroger`);
}

const FEED_FIELDS = ['gtin', 'price', 'regular', 'url', 'availability', 'shipping', 'condition'];

export async function addFeed(f: FormData) {
  await requireAdmin();
  const name = s(f, 'name'), retailer = s(f, 'retailer_name'), url = s(f, 'url');
  if (!name || !retailer || !/^https?:\/\//.test(url)) redirect('/admin/feeds?error=fields');
  const mapping: Record<string, string> = {};
  for (const k of FEED_FIELDS) if (s(f, `col_${k}`)) mapping[k] = s(f, `col_${k}`);
  await q(`INSERT INTO affiliate_feeds (name, retailer_name, network, url, mapping) VALUES ($1,$2,$3,$4,$5)`,
    [name, retailer, s(f, 'network') || 'other', url, JSON.stringify(mapping)]);
  redirect('/admin/feeds?added=1');
}

export async function runFeedNow(f: FormData) {
  await requireAdmin();
  await syncFeed(s(f, 'id'));
  redirect('/admin/feeds?ran=1');
}

export async function toggleFeed(f: FormData) {
  await requireAdmin();
  await q(`UPDATE affiliate_feeds SET active = NOT active WHERE id = $1`, [s(f, 'id')]);
  revalidatePath('/admin/feeds');
}

export async function deleteFeed(f: FormData) {
  await requireAdmin();
  await q(`DELETE FROM affiliate_feeds WHERE id = $1`, [s(f, 'id')]);
  redirect('/admin/feeds');
}

// ---- Editor: deals and coupons ----
import { dealSlug } from '@/lib/feed';

/** datetime-local value + the editor's timezone offset (minutes, from the browser) → Date. */
function localToDate(f: FormData, key: string): Date | null {
  const v = s(f, key);
  if (!v) return null;
  const off = Number(s(f, 'tz_offset') || 0); // minutes behind UTC, as from Date#getTimezoneOffset()
  const d = new Date(v + 'Z');
  if (isNaN(d.getTime())) return null;
  return new Date(d.getTime() + off * 60_000);
}

async function retailerFromForm(f: FormData): Promise<string | null> {
  const id = s(f, 'retailer_id');
  if (id && id !== 'new') return id;
  const name = s(f, 'new_retailer');
  if (!name) return null;
  const [r] = await q<{ id: string }>(
    `INSERT INTO retailers (slug, name, data_basis, website_url) VALUES ($1,$2,'Editor-posted deals',$3)
     ON CONFLICT (slug) DO UPDATE SET website_url = coalesce(retailers.website_url, EXCLUDED.website_url) RETURNING id`,
    [slugify(name), name, s(f, 'new_retailer_url') || null]);
  return r.id;
}

export async function saveDeal(f: FormData) {
  await requireAdmin();
  const id = s(f, 'id');
  const title = s(f, 'title'), url = s(f, 'url');
  const back = (e: string) => redirect(`/admin/deals${id ? `?edit=${id}&` : '?'}error=${e}`);
  if (!title || !/^https?:\/\//.test(url)) back('fields');
  const retailerId = await retailerFromForm(f);
  if (!retailerId) back('store');
  const freebie = b(f, 'is_freebie');
  const priceRaw = s(f, 'price');
  const price = freebie ? 0 : priceRaw ? parseDollars(priceRaw) : null;
  if (priceRaw && price === null && !freebie) back('price');
  const regular = s(f, 'regular_price') ? parseDollars(s(f, 'regular_price')) : null;
  if (s(f, 'regular_price') && !regular) back('price');
  const image = s(f, 'image_url');
  if (image && !/^https:\/\//.test(image)) back('image');
  let productId: string | null = null;
  if (s(f, 'product_slug')) {
    const [p] = await q<{ id: string }>(`SELECT id FROM products WHERE slug = $1`, [s(f, 'product_slug')]);
    if (!p) back('product');
    productId = p.id;
  }
  const status = s(f, 'status') === 'draft' ? 'draft' : 'published';
  const vals = [title.slice(0, 200), s(f, 'description').slice(0, 4000), retailerId, slugify(s(f, 'category') || 'other') || 'other', url,
    image || null, price, regular, s(f, 'shipping_note').slice(0, 80), s(f, 'coupon_code').slice(0, 60) || null, freebie,
    productId, status, localToDate(f, 'expires_at')];
  if (id) {
    await q(`UPDATE deals SET title=$2, description=$3, retailer_id=$4, category=$5, url=$6, image_url=$7, price_cents=$8,
               regular_price_cents=$9, shipping_note=$10, coupon_code=$11, is_freebie=$12, product_id=$13, status=$14, expires_at=$15,
               updated_at=now() WHERE id=$1 AND source='editor'`, [id, ...vals]);
  } else {
    await q(`INSERT INTO deals (slug, title, description, retailer_id, category, url, image_url, price_cents, regular_price_cents,
               shipping_note, coupon_code, is_freebie, product_id, status, expires_at, source)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'editor')`, [dealSlug(title), ...vals]);
  }
  redirect(`/admin/deals?saved=${status}`);
}

export async function setDealStatus(f: FormData) {
  await requireAdmin();
  const st = s(f, 'status');
  if (!['draft', 'published', 'expired'].includes(st)) return;
  await q(`UPDATE deals SET status = $2, updated_at = now(), posted_at = CASE WHEN $2 = 'published' AND status = 'draft' THEN now() ELSE posted_at END WHERE id = $1`, [s(f, 'id'), st]);
  revalidatePath('/admin/deals');
}

export async function deleteDeal(f: FormData) {
  await requireAdmin();
  await q(`DELETE FROM deals WHERE id = $1 AND source = 'editor'`, [s(f, 'id')]);
  redirect('/admin/deals');
}

export async function saveCoupon(f: FormData) {
  await requireAdmin();
  const id = s(f, 'id'), title = s(f, 'title'), url = s(f, 'url');
  if (!title || !/^https?:\/\//.test(url)) redirect(`/admin/coupons?error=fields`);
  const retailerId = await retailerFromForm(f);
  if (!retailerId) redirect('/admin/coupons?error=store');
  const vals = [retailerId, title.slice(0, 160), s(f, 'code').replace(/\s+/g, '').slice(0, 60) || null, s(f, 'description').slice(0, 600), url,
    b(f, 'verified_now') ? new Date() : null, localToDate(f, 'expires_at'), s(f, 'status') === 'draft' ? 'draft' : 'published'];
  if (id) {
    await q(`UPDATE coupons SET retailer_id=$2, title=$3, code=$4, description=$5, url=$6, verified_at=coalesce($7, verified_at), expires_at=$8, status=$9 WHERE id=$1`, [id, ...vals]);
  } else {
    await q(`INSERT INTO coupons (retailer_id, title, code, description, url, verified_at, expires_at, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, vals);
  }
  redirect('/admin/coupons?saved=1');
}

export async function couponAction(f: FormData) {
  await requireAdmin();
  const id = s(f, 'id'), act = s(f, 'act');
  if (act === 'verify') await q(`UPDATE coupons SET verified_at = now() WHERE id = $1`, [id]);
  else if (act === 'expire') await q(`UPDATE coupons SET status = 'expired' WHERE id = $1`, [id]);
  else if (act === 'publish') await q(`UPDATE coupons SET status = 'published' WHERE id = $1`, [id]);
  else if (act === 'delete') await q(`DELETE FROM coupons WHERE id = $1`, [id]);
  revalidatePath('/admin/coupons');
}
