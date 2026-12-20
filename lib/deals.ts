import { q } from './db';
import { STALE_HOURS } from './config';
import { bestDeal, type Deal } from './rules';
import { latestObservations, toObs, type Obs } from './evaluate';

export type ProductRow = {
  id: string; slug: string; brand: string; model: string; configuration: string; description: string;
  category: string; is_example: boolean; image_url: string | null;
};

export type ProductDeal = { product: ProductRow; deal: Deal<Obs> | null; lastChecked: Date | null; retailers: number };

export const CATEGORY_LABELS: Record<string, string> = {
  'robot-vacuum': 'Robot vacuums',
  'tv': 'TVs',
  'headphones': 'Headphones',
  'laptop': 'Laptops',
  'tablet': 'Tablets',
  'smart-home': 'Smart home',
  'kitchen': 'Kitchen',
  'gaming': 'Gaming',
  'wearables': 'Wearables',
  'camera': 'Cameras',
};
export const categoryLabel = (c: string) =>
  CATEGORY_LABELS[c] ?? c.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

export type SortKey = 'best' | 'price' | 'name';

/** Products with their best trusted deal right now. */
export async function getDeals(opts: { ids?: string[]; slugs?: string[]; category?: string; search?: string; sort?: SortKey; excludeExamples?: boolean } = {}): Promise<ProductDeal[]> {
  const where = ['p.active'];
  if (opts.excludeExamples) where.push('NOT p.is_example');
  const params: unknown[] = [];
  if (opts.ids) { params.push(opts.ids); where.push(`p.id = ANY($${params.length})`); }
  if (opts.slugs) { params.push(opts.slugs); where.push(`p.slug = ANY($${params.length})`); }
  if (opts.category) { params.push(opts.category); where.push(`p.category = $${params.length}`); }
  if (opts.search) {
    params.push(`%${opts.search.toLowerCase()}%`);
    where.push(`lower(p.brand || ' ' || p.model || ' ' || p.configuration || ' ' || p.category) LIKE $${params.length}`);
  }
  const products = await q<ProductRow>(
    `SELECT id, slug, brand, model, configuration, description, category, is_example, image_url FROM products p
     WHERE ${where.join(' AND ')} ORDER BY p.is_example, p.brand, p.model`, params);
  if (!products.length) return [];

  const obsRows = await latestObservations(products.map((p) => p.id));
  const byProduct = new Map<string, Obs[]>();
  for (const r of obsRows) {
    const l = byProduct.get(r.product_id) ?? [];
    l.push(toObs(r));
    byProduct.set(r.product_id, l);
  }
  const now = new Date();
  const out = products.map((product) => {
    const obs = byProduct.get(product.id) ?? [];
    const last = obs.reduce<Date | null>((m, o) => (!m || o.observedAt > m ? o.observedAt : m), null);
    return { product, deal: bestDeal(obs, now, STALE_HOURS), lastChecked: last, retailers: obs.length };
  });

  const sort = opts.sort ?? 'best';
  const noDealLast = (a: ProductDeal, b: ProductDeal) => Number(!a.deal) - Number(!b.deal);
  out.sort((a, b) => {
    const n = noDealLast(a, b);
    if (n) return n;
    if (sort === 'price') return (a.deal?.totalCents ?? 0) - (b.deal?.totalCents ?? 0);
    if (sort === 'name') return `${a.product.brand} ${a.product.model}`.localeCompare(`${b.product.brand} ${b.product.model}`);
    return (b.deal?.pctOffRegular ?? -1) - (a.deal?.pctOffRegular ?? -1) || (a.deal?.totalCents ?? 0) - (b.deal?.totalCents ?? 0);
  });
  return out;
}

export async function categories(opts: { excludeExamples?: boolean } = {}): Promise<{ category: string; n: number }[]> {
  return q(`SELECT category, count(*)::int AS n FROM products WHERE active ${opts.excludeExamples ? 'AND NOT is_example' : ''}
            GROUP BY category ORDER BY category`);
}

/** True once at least one active, non-example product exists. */
export async function hasRealProducts(): Promise<boolean> {
  const [r] = await q<{ ok: boolean }>(`SELECT EXISTS (SELECT 1 FROM products WHERE active AND NOT is_example) AS ok`);
  return Boolean(r?.ok);
}
