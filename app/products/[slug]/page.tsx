import { notFound } from 'next/navigation';
import Link from 'next/link';
import { one } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { latestObservations } from '@/lib/evaluate';
import { CHECK_CADENCE } from '@/lib/config';
import { formatCents } from '@/lib/rules';
import OfferTable from '@/components/OfferTable';
import { createWatch } from './actions';
import { getDeals, categoryLabel } from '@/lib/deals';
import { readList } from '@/lib/list';
import { timeAgo } from '@/lib/format';
import { toggleInList } from '@/app/list/actions';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  email: 'Enter a valid email address.',
  target: 'Enter a target price in dollars, for example 400 or 399.99.',
  confirm: 'Please confirm this is the exact model and configuration you want.',
  rate: 'Too many emails sent to this address in the last hour. Please try again later.',
  unsubscribed: 'This email unsubscribed from CartWise. Sign in from the link in a previous email to turn emails back on, or use another address.',
};

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const { error } = await searchParams;
  const product = await one(`SELECT * FROM products WHERE slug = $1 AND active`, [slug]);
  if (!product) notFound();
  const user = await currentUser();
  const existing = user
    ? await one(`SELECT * FROM watches WHERE user_id = $1 AND product_id = $2 AND deleted_at IS NULL`, [user.id, product.id])
    : null;
  const offers = await latestObservations([product.id]);
  const [[item], list] = await Promise.all([getDeals({ ids: [product.id] }), readList()]);
  const deal = item?.deal ?? null;
  const inList = list.includes(product.slug);

  return (
    <div className="stack">
      <div><Link href="/tracker" className="small">← Price tracker</Link></div>
      {product.is_example && (
        <div className="notice example"><b>Example product.</b> This product and its prices are synthetic demo data, not a live offer.</div>
      )}
      <div className="spread">
        <div>
          <span className="badge">{categoryLabel(product.category)}</span>
          <h1 style={{ marginTop: 8 }}>{product.brand} {product.model}</h1>
          <div className="muted">Exact configuration: <b>{product.configuration}</b> · Condition: New</div>
          {product.description && <p className="muted small">{product.description}</p>}
        </div>
        <form action={toggleInList}>
          <input type="hidden" name="slug" value={product.slug} />
          <input type="hidden" name="returnTo" value={`/products/${product.slug}`} />
          <button type="submit" className={inList ? 'secondary' : ''}>{inList ? '✓ On my list' : '+ Add to my list'}</button>
        </form>
      </div>

      <div className="card best-deal">
        {deal ? (
          <div className="spread">
            <div>
              <div className="badge green">Best verified deal</div>
              <div className="price" style={{ fontSize: 36, marginTop: 6 }}>{formatCents(deal.totalCents)}</div>
              <div className="small">
                at <b>{deal.observation.row.retailer_name}</b> ·{' '}
                {deal.observation.shippingCents === 0 ? 'free shipping' : `incl. ${formatCents(deal.observation.shippingCents!)} shipping`} · before tax
              </div>
              <div className="muted tiny">
                Checked {timeAgo(deal.observation.observedAt)}
                {deal.pctOffRegular ? ` · ${deal.pctOffRegular}% below the retailer's listed regular price` : ''}
                {deal.others.length ? ` · ${formatCents(deal.others[0].totalCents - deal.totalCents)} less than the next retailer` : ''}
              </div>
            </div>
            <a className="btn" href={`/go/${deal.observation.id}?src=product`} target="_blank" rel="nofollow noopener">Go to deal →</a>
          </div>
        ) : (
          <div><b>No verified deal right now.</b> <span className="muted small">None of the checked offers is confirmed as in stock, the exact model, with known shipping and recently checked. Watch it below and we&rsquo;ll email you when one is.</span></div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Latest checked offers</h2>
        <OfferTable offers={offers} bestId={deal?.observation.id} />
        <p className="muted tiny" style={{ marginBottom: 0 }}>{CHECK_CADENCE} Totals include known shipping and exclude tax.</p>
      </div>

      <div className="card" id="watch">
        <h2 style={{ marginTop: 0 }}>{existing ? 'Update your watch' : 'Watch this product'}</h2>
        {existing && (
          <div className="notice info" style={{ marginBottom: 14 }}>
            You&rsquo;re already watching this at {formatCents(existing.target_cents)}. Saving changes your target. <Link href="/watches">See my watches</Link>
          </div>
        )}
        {error && ERRORS[error] && <div className="notice err" style={{ marginBottom: 14 }}>{ERRORS[error]}</div>}
        <form action={createWatch} className="stack">
          <input type="hidden" name="productId" value={product.id} />
          <input type="hidden" name="slug" value={product.slug} />
          <div>
            <label htmlFor="target">Most you&rsquo;ll pay, including shipping, before tax</label>
            <div className="money" style={{ maxWidth: 220 }}>
              <span>$</span>
              <input id="target" name="target" type="text" inputMode="decimal" required placeholder="400"
                defaultValue={existing ? (existing.target_cents / 100).toString() : ''} />
            </div>
          </div>
          {!user && (
            <div>
              <label htmlFor="email">Email for your alert</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" style={{ maxWidth: 360 }} />
              <div className="muted tiny">We&rsquo;ll send one link to confirm it. We only email you about your watches.</div>
            </div>
          )}
          <label className="check">
            <input type="checkbox" name="confirm" required />
            <span>This is the exact model and configuration I want: <b>{product.brand} {product.model}, {product.configuration}, new</b>. Alert me only for offers that match it, are in stock and have known shipping.</span>
          </label>
          <div className="row">
            <button type="submit">{existing ? 'Update target' : user ? 'Start watching' : 'Start watching'}</button>
            {user && <span className="muted small">Signed in as {user.email}</span>}
          </div>
        </form>
      </div>
    </div>
  );
}
