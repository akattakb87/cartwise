import Link from 'next/link';
import { getDeals } from '@/lib/deals';
import { readList } from '@/lib/list';
import { currentUser } from '@/lib/auth';
import { CHECK_CADENCE } from '@/lib/config';
import { formatCents } from '@/lib/rules';
import { timeAgo } from '@/lib/format';
import { clearList, toggleInList, watchList } from './actions';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  target: 'Enter a target price in dollars for each product you tick, for example 399.',
  none: 'Tick at least one product to watch.',
  confirm: 'Please confirm these are the exact products you want.',
  email: 'Enter a valid email address.',
  rate: 'Too many emails sent to this address in the last hour. Please try again later.',
  unsubscribed: 'This email unsubscribed from CartWise. Use another address, or sign in from a previous email to turn alerts back on.',
};

export default async function MyList({ searchParams }: { searchParams: Promise<{ error?: string; item?: string }> }) {
  const sp = await searchParams;
  const slugs = await readList();
  const [items, user] = await Promise.all([slugs.length ? getDeals({ slugs, sort: 'name' }) : Promise.resolve([]), currentUser()]);
  const withDeal = items.filter((i) => i.deal);
  const total = withDeal.reduce((s, i) => s + i.deal!.totalCents, 0);

  if (!items.length) {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <h1>Your shopping list is empty</h1>
        <p className="muted">Browse the products and tap <b>+ Add to list</b> on anything you plan to buy. We&rsquo;ll show the best verified deal for each one here.</p>
        <Link href="/tracker" className="btn">Browse products</Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1>My shopping list</h1>
          <div className="muted small">{items.length} product{items.length === 1 ? '' : 's'} · best verified deal for each, price + shipping before tax</div>
        </div>
        <div className="row">
          <Link href="/tracker" className="btn secondary">+ Add more</Link>
          <form action={clearList}><button type="submit" className="danger">Clear list</button></form>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table>
          <thead><tr><th>Product</th><th>Best deal</th><th>Where</th><th>Checked</th><th></th></tr></thead>
          <tbody>
            {items.map(({ product: p, deal, lastChecked }) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/products/${p.slug}`}><b>{p.brand} {p.model}</b></Link>
                  <div className="muted tiny">{p.configuration}{p.is_example ? ' · Example data' : ''}</div>
                </td>
                <td>
                  {deal ? (
                    <>
                      <b>{formatCents(deal.totalCents)}</b>
                      {deal.pctOffRegular ? <div className="tiny" style={{ color: 'var(--green)' }}>{deal.pctOffRegular}% off listed price</div> : null}
                      {deal.others.length > 0 && (
                        <div className="tiny muted">saves {formatCents(deal.others[0].totalCents - deal.totalCents)} vs next retailer</div>
                      )}
                    </>
                  ) : <span className="muted small">No verified deal now</span>}
                </td>
                <td className="small">{deal ? deal.observation.row.retailer_name : '—'}</td>
                <td className="small muted">{deal ? timeAgo(deal.observation.observedAt) : lastChecked ? timeAgo(lastChecked) : 'Never'}</td>
                <td>
                  <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    {deal && <a className="btn" href={`/go/${deal.observation.id}?src=list`} target="_blank" rel="nofollow noopener">Go to deal</a>}
                    <form action={toggleInList}>
                      <input type="hidden" name="slug" value={p.slug} />
                      <input type="hidden" name="returnTo" value="/list" />
                      <button type="submit" className="link" aria-label={`Remove ${p.brand} ${p.model}`}>Remove</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td><b>Total for {withDeal.length} item{withDeal.length === 1 ? '' : 's'} with a deal</b></td>
              <td colSpan={4}><span className="price">{formatCents(total)}</span> <span className="muted tiny">before tax</span></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <form action={watchList} className="card stack" id="watch">
        <div>
          <h2 style={{ marginTop: 0 }}>Waiting for a lower price?</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Set the most you&rsquo;ll pay for each product. We&rsquo;ll email you once when a verified offer meets it, and again only if it drops further.
            Each target starts at $1 below today&rsquo;s best deal.
          </p>
        </div>
        {sp.error && ERRORS[sp.error] && <div className="notice err">{ERRORS[sp.error]}</div>}
        <table>
          <thead><tr><th>Watch</th><th>Product</th><th>Alert me at or below (incl. shipping)</th></tr></thead>
          <tbody>
            {items.map(({ product: p, deal }) => (
              <tr key={p.id}>
                <td><input type="checkbox" name={`include_${p.slug}`} defaultChecked aria-label={`Watch ${p.brand} ${p.model}`} /></td>
                <td>{p.brand} {p.model}<div className="muted tiny">{p.configuration}</div></td>
                <td>
                  <div className="money" style={{ maxWidth: 160 }}>
                    <span>$</span>
                    <input type="text" inputMode="decimal" name={`target_${p.slug}`} aria-label={`Target for ${p.brand} ${p.model}`}
                      defaultValue={deal && deal.totalCents > 200 ? ((deal.totalCents - 100) / 100).toFixed(2) : ''}
                      placeholder={deal ? undefined : 'e.g. 299'}
                      style={sp.error === 'target' && sp.item === p.slug ? { borderColor: 'var(--red)' } : undefined} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!user && (
          <div>
            <label htmlFor="email">Email for alerts</label>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" style={{ maxWidth: 360 }} />
            <div className="muted tiny">One confirmation link covers every product you tick.</div>
          </div>
        )}
        <label className="check">
          <input type="checkbox" name="confirm" required />
          <span>These are the exact models and configurations I want, new. Alert me only for offers that match, are in stock and have known shipping.</span>
        </label>
        <div className="row">
          <button type="submit">Watch my list</button>
          {user && <span className="muted small">Alerts go to {user.email}</span>}
        </div>
      </form>
      <p className="muted tiny">{CHECK_CADENCE}</p>
    </div>
  );
}
