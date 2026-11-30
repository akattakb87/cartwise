'use server';

import { headers } from 'next/headers';
import { pool } from '@/lib/db';
import { slugify, validatePriceCsv, validateProductCsv } from '@/lib/csv';
import { runEvaluation } from '@/lib/evaluate';

export type ImportState = { ok: boolean; message: string; errors: string[] } | null;

async function requireAdmin() {
  const password = process.env.ADMIN_PASSWORD;
  const h = (await headers()).get('authorization') ?? '';
  const decoded = h.startsWith('Basic ') ? atob(h.slice(6)) : '';
  if (!password || decoded.slice(decoded.indexOf(':') + 1) !== password) throw new Error('Not authorized');
}

/** All-or-nothing: any invalid row means nothing is saved. */
export async function importProducts(_prev: ImportState, form: FormData): Promise<ImportState> {
  await requireAdmin();
  const { rows, errors } = validateProductCsv(String(form.get('csv') ?? ''));
  if (errors.length) return { ok: false, message: 'Nothing was imported. Fix these and try again:', errors };
  const client = await pool().connect();
  let added = 0;
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      const res = await client.query(
        `INSERT INTO products (slug, brand, model, configuration, category, description, gtin)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO UPDATE SET category = EXCLUDED.category, description = EXCLUDED.description,
           gtin = coalesce(EXCLUDED.gtin, products.gtin), active = true`,
        [slugify(`${r.brand} ${r.model} ${r.configuration}`), r.brand, r.model, r.configuration, slugify(r.category), r.description, r.gtin]);
      added += res.rowCount ?? 0;
    }
    await client.query('COMMIT');
  } catch (e: any) {
    await client.query('ROLLBACK');
    return { ok: false, message: 'Nothing was imported: database error.', errors: [String(e?.message ?? e)] };
  } finally { client.release(); }
  return { ok: true, message: `Imported or updated ${added} product(s). Their slugs are listed under Products & retailers.`, errors: [] };
}

export async function importPrices(_prev: ImportState, form: FormData): Promise<ImportState> {
  await requireAdmin();
  const { rows, errors } = validatePriceCsv(String(form.get('csv') ?? ''));
  if (errors.length) return { ok: false, message: 'Nothing was imported. Fix these and try again:', errors };

  const client = await pool().connect();
  const touched = new Set<string>();
  let createdRetailers = 0;
  try {
    const products = new Map<string, { id: string; is_example: boolean }>(
      (await client.query(`SELECT slug, id, is_example FROM products`)).rows.map((p) => [p.slug, p]));
    const missing = [...new Set(rows.filter((r) => !products.has(r.product)).map((r) => `Line ${r.line}: unknown product "${r.product}"`))];
    if (missing.length) return { ok: false, message: 'Nothing was imported. These product slugs don’t exist (copy them from Products & retailers):', errors: missing };

    await client.query('BEGIN');
    const retailers = new Map<string, { id: string; is_example: boolean }>();
    for (const r of (await client.query(`SELECT slug, name, id, is_example FROM retailers`)).rows) {
      retailers.set(r.slug, r); retailers.set(r.name.toLowerCase(), r);
    }
    for (const r of rows) {
      let ret = retailers.get(r.retailer) ?? retailers.get(r.retailer.toLowerCase()) ?? retailers.get(slugify(r.retailer));
      if (!ret) {
        const { rows: [created] } = await client.query(
          `INSERT INTO retailers (slug, name, data_basis) VALUES ($1,$2,'Manual check of public listing')
           ON CONFLICT (slug) DO UPDATE SET name = retailers.name RETURNING id, is_example`, [slugify(r.retailer), r.retailer]);
        ret = created; createdRetailers++;
        retailers.set(slugify(r.retailer), created); retailers.set(r.retailer.toLowerCase(), created);
      }
      const prod = products.get(r.product)!;
      await client.query(
        `INSERT INTO observations (product_id, retailer_id, price_cents, shipping_cents, regular_price_cents, condition, seller,
           seller_approved, in_stock, exact_match, requires_coupon, offer_url, observed_at, source, is_example, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,coalesce($13, now()),'manual',$14,'CSV import')`,
        [prod.id, ret!.id, r.priceCents, r.shippingCents, r.regularPriceCents, r.condition, r.seller, r.sellerApproved,
         r.inStock, r.exactMatch, r.requiresCoupon, r.url, r.observedAt, prod.is_example || ret!.is_example]);
      touched.add(prod.id);
    }
    await client.query('COMMIT');
  } catch (e: any) {
    await client.query('ROLLBACK').catch(() => {});
    return { ok: false, message: 'Nothing was imported: database error.', errors: [String(e?.message ?? e)] };
  } finally { client.release(); }

  let sent = 0, failed = 0;
  for (const productId of touched) {
    const r = await runEvaluation({ productId });
    sent += r.alertsSent; failed += r.alertsFailed;
  }
  return {
    ok: true,
    message: `Imported ${rows.length} price check(s) for ${touched.size} product(s)${createdRetailers ? `, added ${createdRetailers} new retailer(s)` : ''}. Alert rules ran: ${sent} alert(s) sent${failed ? `, ${failed} failed (will retry)` : ''}.`,
    errors: [],
  };
}
