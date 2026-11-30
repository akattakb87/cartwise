// Affiliate-network product feeds (Impact, CJ, Awin, Rakuten, and Google-Shopping-format feeds).
// Feeds are the retailer's own data, distributed to approved publishers. Rows are matched to CartWise products by GTIN.
import { moneyToCents, type SourceOffer } from './common.ts';
import { normalizeGtin } from '../gtin.ts';

export const NETWORKS: Record<string, string> = {
  impact: 'Impact (Walmart, Target and others)',
  cj: 'CJ Affiliate',
  awin: 'Awin',
  rakuten: 'Rakuten Advertising',
  google: 'Google Shopping format (many networks)',
  other: 'Other CSV/TSV feed',
};

/** Candidate column names per field, lowercase, checked in order. Works across the common network formats. */
export const DEFAULT_COLUMNS: Record<string, string[]> = {
  gtin: ['gtin', 'product_gtin', 'upc', 'ean', 'gtin13', 'gtin12', 'barcode', 'isbn'],
  price: ['sale_price', 'saleprice', 'sale price', 'current_price', 'currentprice', 'search_price', 'store_price', 'price', 'retail_price'],
  regular: ['original_price', 'originalprice', 'list_price', 'rrp_price', 'rrp', 'base_price', 'retail price', 'msrp', 'price'],
  url: ['aw_deep_link', 'buy url', 'buy_url', 'click_url', 'url', 'link', 'product url', 'producturl', 'deeplink', 'merchant_deep_link'],
  availability: ['availability', 'stock_availability', 'stockavailability', 'in_stock', 'stock_status', 'instock'],
  shipping: ['shipping', 'shipping_price', 'shipping_cost', 'shipping cost', 'delivery_cost', 'shippingrate', 'shipping_rate'],
  condition: ['condition', 'item_condition'],
  title: ['title', 'name', 'product_name', 'product name'],
};

export type ColumnMap = Record<keyof typeof DEFAULT_COLUMNS, number> & { priceAll: number[]; regularAll: number[] };

/** Resolve header → column index per field. Overrides map field → exact header name. */
export function resolveColumns(header: string[], overrides: Record<string, string> = {}): ColumnMap {
  const h = header.map((x) => x.trim().toLowerCase());
  const out = {} as ColumnMap;
  for (const [field, cands] of Object.entries(DEFAULT_COLUMNS)) {
    const o = overrides[field]?.trim().toLowerCase();
    out[field as keyof ColumnMap] = o ? h.indexOf(o) : cands.map((c) => h.indexOf(c)).find((i) => i >= 0) ?? -1;
  }
  // Price/regular: every matching column in priority order, so an empty sale_price falls back to price.
  const all = (field: string) => (overrides[field] ? [out[field as keyof ColumnMap] as number] : DEFAULT_COLUMNS[field].map((c) => h.indexOf(c)))
    .filter((i, k, a) => i >= 0 && a.indexOf(i) === k);
  out.priceAll = all('price');
  out.regularAll = all('regular');
  return out;
}

const IN_STOCK = new Set(['in stock', 'instock', 'in_stock', 'yes', 'y', 'true', '1', 'available', 'limited availability', 'limited stock']);
const OUT_STOCK = new Set(['out of stock', 'outofstock', 'out_of_stock', 'no', 'n', 'false', '0', 'unavailable', 'discontinued', 'preorder', 'pre-order', 'backorder']);

/** Shipping: blank → unknown; "free"/0 → 0; "US:::5.99 USD" or "5.99" → cost. */
export function parseShipping(v: string | undefined): number | null {
  if (v === undefined) return null;
  const s = v.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('free')) return 0;
  const last = s.split(':').pop()!;
  return moneyToCents(last);
}

export function mapFeedRow(row: string[], cols: ColumnMap, retailerName: string): { gtin: string; offer: SourceOffer; title: string } | null {
  const get = (i: number) => (i >= 0 ? (row[i] ?? '').trim() : '');
  const gtin = normalizeGtin(get(cols.gtin));
  if (!gtin) return null;
  let listed: number | null = null, usedCol = -1;
  for (const i of cols.priceAll) { const v = moneyToCents(get(i)); if (v) { listed = v; usedCol = i; break; } }
  const regularRaw = cols.regularAll.filter((i) => i !== usedCol).map((i) => moneyToCents(get(i))).find((v) => v && listed && v > listed) ?? null;
  const url = get(cols.url);
  if (!listed || !/^https?:\/\//.test(url)) return null;
  const avail = get(cols.availability).toLowerCase();
  const cond = get(cols.condition).toLowerCase();
  return {
    gtin,
    title: get(cols.title),
    offer: {
      priceCents: listed,
      shippingCents: cols.shipping >= 0 ? parseShipping(get(cols.shipping)) : null,
      regularPriceCents: regularRaw && regularRaw > listed ? regularRaw : null,
      // Unknown availability is treated as NOT in stock, so it can't become a deal by accident.
      inStock: IN_STOCK.has(avail) ? true : OUT_STOCK.has(avail) ? false : false,
      condition: !cond || cond === 'new' ? 'new' : cond.includes('refurb') || cond.includes('renew') ? 'renewed' : 'used',
      seller: retailerName, sellerApproved: true, url,
    },
  };
}

/** Incremental CSV/TSV/pipe parser for large feeds: handles quotes and newlines inside quotes, across chunks. */
export class StreamingCsv {
  private field = ''; private row: string[] = []; private inQuotes = false; private pendingQuote = false;
  delimiter: string | null = null;
  private onRow: (row: string[]) => void | false;
  constructor(onRow: (row: string[]) => void | false) { this.onRow = onRow; }
  private stopped = false;
  get done() { return this.stopped; }
  private emit() {
    this.row.push(this.field); this.field = '';
    const r = this.row; this.row = [];
    if (r.length > 1 || r[0] !== '') if (this.onRow(r) === false) this.stopped = true;
  }
  push(chunk: string) {
    if (this.delimiter === null) {
      const firstLine = chunk.split('\n')[0];
      const counts = ['\t', ',', '|'].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1]);
      this.delimiter = counts[0][1] > 1 ? counts[0][0] : ',';
    }
    const d = this.delimiter;
    for (let i = 0; i < chunk.length && !this.stopped; i++) {
      const c = chunk[i];
      if (this.pendingQuote) {
        this.pendingQuote = false;
        if (c === '"') { this.field += '"'; continue; }
        this.inQuotes = false;
      }
      if (this.inQuotes) { if (c === '"') this.pendingQuote = true; else this.field += c; continue; }
      if (c === '"' && this.field === '') this.inQuotes = true;
      else if (c === d) { this.row.push(this.field); this.field = ''; }
      else if (c === '\n') this.emit();
      else if (c !== '\r') this.field += c;
    }
  }
  end() { if (!this.stopped && (this.field !== '' || this.row.length)) this.emit(); }
}

/** Stream a feed URL (optionally gzip) row by row. Returns rows read. */
export async function streamFeed(url: string, onRow: (row: string[]) => void | false, maxRows = 5_000_000): Promise<number> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error(`Feed download failed: HTTP ${res.status}`);
  const gz = /\.gz($|\?)/i.test(url) || /gzip/i.test(res.headers.get('content-type') ?? '');
  let stream: ReadableStream<Uint8Array> = res.body;
  if (gz) stream = stream.pipeThrough(new DecompressionStream('gzip') as any);
  const reader = stream.pipeThrough(new TextDecoderStream() as any).getReader() as ReadableStreamDefaultReader<string>;
  let n = 0;
  const parser = new StreamingCsv((row) => (++n > maxRows ? false : onRow(row)));
  while (!parser.done) {
    const { value, done } = await reader.read();
    if (done) break;
    parser.push(value);
  }
  if (!parser.done) parser.end(); else await reader.cancel().catch(() => {});
  return Math.min(n, maxRows);
}
