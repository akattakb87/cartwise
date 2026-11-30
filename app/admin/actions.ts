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
