import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getDeal, pctOff, relatedDeals } from '@/lib/feed';
import { formatCents } from '@/lib/rules';
import { absTime, timeAgo } from '@/lib/format';
import { categoryLabel } from '@/lib/deals';
import DealItem, { priceText } from '@/components/DealItem';
import CouponCode from '@/components/CouponCode';
import FeedSidebar from '@/components/FeedSidebar';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await getDeal((await params).slug);
  return d ? { title: `${d.title} | CartWise`, description: d.description.slice(0, 160) } : {};
}

export default async function DealPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getDeal((await params).slug);
  if (!d) notFound();
  const expired = d.status === 'expired' || (d.expires_at && new Date(d.expires_at) <= new Date());
  const pct = pctOff(d.price_cents, d.regular_price_cents);
  const related = await relatedDeals(d);
  return (
    <div className="feed-layout">
      <div className="feed-main stack">
        <div className="small"><Link href="/deals">Deals</Link> › <Link href={`/c/${d.category}`}>{categoryLabel(d.category)}</Link> › <Link href={`/stores/${d.retailer_slug}`}>{d.retailer_name}</Link></div>
        {expired && <div className="notice err"><b>This deal has expired.</b> The price or offer may no longer be available.</div>}
        {d.is_example && <div className="notice example"><b>Example deal.</b> Synthetic demo data, not a real offer.</div>}
        <div className="card deal-detail">
          {d.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.image_url} alt="" className="deal-detail-img" />
          )}
          <div className="stack" style={{ flex: 1 }}>
            <h1 style={{ fontSize: 26 }}>{d.title}</h1>
            <div className="row" style={{ gap: 12 }}>
              <span className="price">{priceText(d)}</span>
              {d.regular_price_cents && pct ? <span className="muted">Listed regular price <s>{formatCents(d.regular_price_cents)}</s></span> : null}
              {pct ? <span className="pct">{pct}% off</span> : null}
            </div>
            <div className="small">at <Link href={`/stores/${d.retailer_slug}`}><b>{d.retailer_name}</b></Link>{d.shipping_note ? ` · ${d.shipping_note}` : ''}</div>
            {d.coupon_code && <div className="row small"><span>Use code:</span><CouponCode id={d.id} code={d.coupon_code} /></div>}
            {!expired && <div><a className="btn" href={`/go/d/${d.id}`} target="_blank" rel="nofollow sponsored noopener">Get this deal at {d.retailer_name} →</a></div>}
            <div className="tiny muted">
              {d.source === 'auto'
                ? <>Posted automatically from a verified price check{d.observed_at ? ` (${absTime(d.observed_at)})` : ''}.</>
                : <>Posted by CartWise editors {timeAgo(d.posted_at)} ({absTime(d.posted_at)}).</>}
              {d.expires_at && ` Ends ${absTime(d.expires_at)}.`} Prices can change; confirm at checkout.
            </div>
          </div>
        </div>
        {d.description && <div className="card"><h2 style={{ marginTop: 0 }}>Details</h2><p style={{ whiteSpace: 'pre-line', margin: 0 }}>{d.description}</p></div>}
        {d.product_slug && (
          <div className="card spread">
            <div><b>Want it cheaper?</b> <span className="small muted">Compare every retailer we track and get an email when the price drops further.</span></div>
            <Link href={`/products/${d.product_slug}`} className="btn secondary">Compare &amp; track price</Link>
          </div>
        )}
        {related.length > 0 && <section><h2>More deals like this</h2><div className="deal-list">{related.map((r) => <DealItem key={r.id} d={r} />)}</div></section>}
      </div>
      <FeedSidebar />
    </div>
  );
}
