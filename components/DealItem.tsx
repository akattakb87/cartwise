import Link from 'next/link';
import { formatCents } from '@/lib/rules';
import { timeAgo } from '@/lib/format';
import { categoryLabel } from '@/lib/deals';
import { pctOff, type DealRow } from '@/lib/feed';

export function priceText(d: Pick<DealRow, 'price_cents' | 'is_freebie'>) {
  if (d.is_freebie || d.price_cents === 0) return 'FREE';
  return d.price_cents === null ? '' : formatCents(d.price_cents);
}

function expiresText(d: DealRow) {
  if (!d.expires_at) return null;
  const h = (new Date(d.expires_at).getTime() - Date.now()) / 3_600_000;
  if (h <= 0) return 'Expired';
  if (h < 24) return `Ends in ${Math.max(1, Math.round(h))}h`;
  return `Ends ${new Date(d.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export default function DealItem({ d }: { d: DealRow }) {
  const pct = pctOff(d.price_cents, d.regular_price_cents);
  const exp = expiresText(d);
  return (
    <article className="deal-row">
      <Link href={`/deals/${d.slug}`} className="deal-row-img" aria-hidden tabIndex={-1}>
        {d.image_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={d.image_url} alt="" loading="lazy" />
          : <span className="deal-row-ph">{d.retailer_name.slice(0, 1)}</span>}
      </Link>
      <div className="deal-row-body">
        <div className="row tiny" style={{ gap: 6 }}>
          <Link href={`/stores/${d.retailer_slug}`} className="store-tag">{d.retailer_name}</Link>
          <Link href={`/c/${d.category}`} className="muted">{categoryLabel(d.category)}</Link>
          {d.source === 'auto' && <span className="badge green" title="Created automatically from a verified price check">Price verified</span>}
          {d.is_example && <span className="badge amber">Example</span>}
          {exp && <span className="badge amber">{exp}</span>}
        </div>
        <h3><Link href={`/deals/${d.slug}`}>{d.title}</Link></h3>
        <div className="row small" style={{ gap: 10 }}>
          <span className="deal-price">{priceText(d)}</span>
          {d.regular_price_cents && pct ? <span className="muted"><s>{formatCents(d.regular_price_cents)}</s></span> : null}
          {pct ? <span className="pct">{pct}% off</span> : null}
          {d.shipping_note && <span className="muted">{d.shipping_note}</span>}
          {d.coupon_code && <span className="code-chip">Code: {d.coupon_code}</span>}
        </div>
        <div className="tiny muted">
          {d.source === 'auto' && d.observed_at ? `Price checked ${timeAgo(d.observed_at)}` : `Posted ${timeAgo(d.posted_at)}`}
          {d.clicks_48h > 0 ? ` · ${d.clicks_48h} shopper${d.clicks_48h === 1 ? '' : 's'} clicked in 48h` : ''}
        </div>
      </div>
      <div className="deal-row-cta">
        <a className="btn" href={`/go/d/${d.id}`} target="_blank" rel="nofollow sponsored noopener">Get deal</a>
      </div>
    </article>
  );
}
