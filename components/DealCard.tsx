import Link from 'next/link';
import { formatCents } from '@/lib/rules';
import { timeAgo } from '@/lib/format';
import { categoryLabel, type ProductDeal } from '@/lib/deals';
import { toggleInList } from '@/app/list/actions';

export default function DealCard({ item, inList, returnTo }: { item: ProductDeal; inList: boolean; returnTo: string }) {
  const { product: p, deal } = item;
  return (
    <div className="card deal">
      <div className="row" style={{ gap: 6 }}>
        <span className="badge">{categoryLabel(p.category)}</span>
        {p.is_example && <span className="badge amber">Example</span>}
        {deal?.pctOffRegular ? <span className="badge green">{deal.pctOffRegular}% off listed price</span> : null}
      </div>
      {p.image_url && (
        <Link href={`/products/${p.slug}`} className="deal-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_url} alt="" loading="lazy" />
        </Link>
      )}
      <Link href={`/products/${p.slug}`} className="deal-title">
        <h3>{p.brand} {p.model}</h3>
        <div className="muted small">{p.configuration}</div>
      </Link>
      <div className="deal-price">
        {deal ? (
          <>
            <div className="muted tiny">Best verified total, before tax</div>
            <div className="price">{formatCents(deal.totalCents)}</div>
            <div className="small">
              at <b>{deal.observation.row.retailer_name}</b>
              {deal.observation.shippingCents === 0 ? ' · free shipping' : ` · incl. ${formatCents(deal.observation.shippingCents!)} shipping`}
            </div>
            {deal.observation.regularPriceCents && deal.pctOffRegular ? (
              <div className="tiny muted">Listed regular price <s>{formatCents(deal.observation.regularPriceCents)}</s></div>
            ) : null}
            <div className="tiny muted">
              Checked {timeAgo(deal.observation.observedAt)}
              {deal.others.length ? ` · ${deal.others.length + 1} retailers compared` : ''}
            </div>
          </>
        ) : (
          <div className="muted small">No verified deal right now{item.lastChecked ? ` · last checked ${timeAgo(item.lastChecked)}` : ''}</div>
        )}
      </div>
      <div className="row" style={{ marginTop: 'auto' }}>
        <form action={toggleInList}>
          <input type="hidden" name="slug" value={p.slug} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <button type="submit" className={inList ? 'secondary' : ''}>{inList ? '✓ On my list' : '+ Add to list'}</button>
        </form>
        {deal && <a className="btn secondary" href={`/go/${deal.observation.id}?src=card`} rel="nofollow noopener" target="_blank">View deal</a>}
      </div>
    </div>
  );
}
