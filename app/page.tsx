import Link from 'next/link';
import { q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { timeAgo } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Row = {
  slug: string; brand: string; model: string; configuration: string; is_example: boolean;
  min_total: number | null; last_checked: Date | null; retailers: number;
};

export default async function Home() {
  const products = await q<Row>(
    `SELECT p.slug, p.brand, p.model, p.configuration, p.is_example,
            min(l.price_cents + l.shipping_cents) FILTER (WHERE l.in_stock AND l.exact_match AND l.shipping_cents IS NOT NULL) AS min_total,
            max(l.observed_at) AS last_checked, count(l.id)::int AS retailers
     FROM products p
     LEFT JOIN LATERAL (
       SELECT DISTINCT ON (o.retailer_id) o.* FROM observations o
       WHERE o.product_id = p.id ORDER BY o.retailer_id, o.observed_at DESC
     ) l ON true
     WHERE p.active
     GROUP BY p.id ORDER BY p.is_example, p.brand, p.model`);

  return (
    <>
      <h1>Stop checking. Get one email when it&rsquo;s your price.</h1>
      <p className="lead">
        Pick the exact robot vacuum you already want, set the most you&rsquo;ll pay including shipping, and CartWise
        emails you when a checked offer meets it. No account to set up, just a verified email.
      </p>
      <div className="steps">
        <span className="on">1. Pick your exact model</span><span>2. Set your target</span>
        <span>3. Confirm email</span><span>4. Get a relevant alert</span>
      </div>

      <h2>Supported products</h2>
      {products.length === 0 && (
        <div className="notice info">No products yet. An admin can add them at <Link href="/admin">/admin</Link>.</div>
      )}
      <div className="grid">
        {products.map((p) => (
          <Link key={p.slug} href={`/products/${p.slug}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            {p.is_example && <span className="badge amber">Example product</span>}
            <h3 style={{ marginTop: 8 }}>{p.brand} {p.model}</h3>
            <div className="muted small">{p.configuration}</div>
            <div style={{ marginTop: 14 }}>
              {p.min_total !== null ? (
                <>
                  <div className="muted tiny">Lowest checked total, before tax</div>
                  <div className="price">{formatCents(p.min_total)}</div>
                </>
              ) : (
                <div className="muted small">No confirmed offer yet</div>
              )}
              {p.last_checked && <div className="muted tiny">Checked {timeAgo(p.last_checked)} · {p.retailers} retailer{p.retailers === 1 ? '' : 's'}</div>}
            </div>
            <div style={{ marginTop: 14, fontWeight: 700, color: 'var(--green)' }}>Watch this product →</div>
          </Link>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 24 }}>
        Want something we don&rsquo;t track yet? The pilot covers a small set of robot vacuums from up to two retailers.
      </p>
    </>
  );
}
