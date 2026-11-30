// Minimal CSV parsing + validation for admin bulk import. Pure functions (unit-tested).
import { parseDollars } from './rules.ts';
import { normalizeGtin } from './gtin.ts';

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;
  const src = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f !== ''));
}

function toObjects(text: string): { header: string[]; records: Record<string, string>[] } {
  const rows = parseCsv(text);
  if (!rows.length) return { header: [], records: [] };
  const header = rows[0].map((h) => h.toLowerCase().replace(/[^a-z_]/g, ''));
  return { header, records: rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))) };
}

const bool = (v: string, dflt: boolean): boolean | null => {
  if (v === '') return dflt;
  const x = v.toLowerCase();
  if (['yes', 'y', 'true', '1'].includes(x)) return true;
  if (['no', 'n', 'false', '0'].includes(x)) return false;
  return null;
};

export type PriceRow = {
  line: number; product: string; retailer: string; priceCents: number; shippingCents: number | null;
  regularPriceCents: number | null; inStock: boolean; exactMatch: boolean; condition: string; seller: string;
  sellerApproved: boolean; requiresCoupon: boolean; url: string; observedAt: Date | null;
};

export const PRICE_COLUMNS = ['product', 'retailer', 'price', 'shipping', 'regular_price', 'in_stock', 'exact_match',
  'condition', 'seller', 'seller_approved', 'coupon', 'url', 'checked_at'];

/** Validate price-check rows. Blank shipping = unknown (never alerts); "free" or 0 = free shipping. */
export function validatePriceCsv(text: string, now = new Date()): { rows: PriceRow[]; errors: string[] } {
  const { header, records } = toObjects(text);
  const errors: string[] = [];
  for (const req of ['product', 'retailer', 'price', 'url']) if (!header.includes(req)) errors.push(`Missing column "${req}".`);
  if (errors.length) return { rows: [], errors };
  const rows: PriceRow[] = [];
  records.forEach((r, i) => {
    const line = i + 2;
    const err = (m: string) => errors.push(`Line ${line}: ${m}`);
    const price = parseDollars(r.price);
    const shipRaw = (r.shipping ?? '').toLowerCase();
    const shipping = shipRaw === '' ? null : shipRaw === 'free' ? 0 : parseDollars(shipRaw);
    const regular = r.regular_price ? parseDollars(r.regular_price) : null;
    const inStock = bool(r.in_stock ?? '', true), exact = bool(r.exact_match ?? '', true);
    const approved = bool(r.seller_approved ?? '', true), coupon = bool(r.coupon ?? '', false);
    const condition = (r.condition || 'new').toLowerCase();
    let observedAt: Date | null = null;
    if (r.checked_at) {
      observedAt = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(r.checked_at) ? r.checked_at : r.checked_at + 'Z');
      if (isNaN(observedAt.getTime())) err('checked_at must be a date/time like 2026-11-28T15:00Z.');
      else if (observedAt.getTime() > now.getTime() + 5 * 60_000) err('checked_at is in the future.');
    }
    if (!r.product) err('product slug is empty.');
    if (!r.retailer) err('retailer is empty.');
    if (!price) err(`price "${r.price}" is not a dollar amount.`);
    if (shipRaw !== '' && shipping === null) err(`shipping "${r.shipping}" is not a dollar amount, "free" or blank.`);
    if (r.regular_price && !regular) err(`regular_price "${r.regular_price}" is not a dollar amount.`);
    if (inStock === null || exact === null || approved === null || coupon === null) err('yes/no columns must be yes, no, true, false, 1 or 0.');
    if (!['new', 'renewed', 'used'].includes(condition)) err('condition must be new, renewed or used.');
    if (!/^https?:\/\//.test(r.url)) err('url must start with http:// or https://');
    rows.push({
      line, product: r.product, retailer: r.retailer, priceCents: price ?? 0, shippingCents: shipping,
      regularPriceCents: regular, inStock: !!inStock, exactMatch: !!exact, condition, seller: r.seller ?? '',
      sellerApproved: !!approved, requiresCoupon: !!coupon, url: r.url, observedAt,
    });
  });
  if (!records.length) errors.push('No data rows found below the header.');
  return { rows, errors };
}

export type ProductRowIn = { line: number; brand: string; model: string; configuration: string; category: string; description: string; gtin: string | null };

export function validateProductCsv(text: string): { rows: ProductRowIn[]; errors: string[] } {
  const { header, records } = toObjects(text);
  const errors: string[] = [];
  for (const req of ['brand', 'model', 'configuration', 'category']) if (!header.includes(req)) errors.push(`Missing column "${req}".`);
  if (errors.length) return { rows: [], errors };
  const rows = records.map((r, i) => {
    for (const k of ['brand', 'model', 'configuration', 'category']) if (!r[k]) errors.push(`Line ${i + 2}: ${k} is empty.`);
    const rawG = r.gtin || r.upc || r.ean || '';
    const gtin = rawG ? normalizeGtin(rawG) : null;
    if (rawG && !gtin) errors.push(`Line ${i + 2}: barcode "${rawG}" is not a valid UPC/EAN/GTIN.`);
    return { line: i + 2, brand: r.brand, model: r.model, configuration: r.configuration, category: r.category, description: r.description ?? '', gtin };
  });
  if (!records.length) errors.push('No data rows found below the header.');
  return { rows, errors };
}

export const slugify = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
