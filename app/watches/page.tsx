import Link from 'next/link';
import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { latestObservations } from '@/lib/evaluate';
import { CHECK_CADENCE } from '@/lib/config';
import { formatCents } from '@/lib/rules';
import { absTime, timeAgo } from '@/lib/format';
import OfferTable from '@/components/OfferTable';
import { deleteWatch, resubscribe, setPaused, signOut, updateTarget } from './actions';

export const dynamic = 'force-dynamic';

export default async function Watches({ searchParams }: { searchParams: Promise<{ activated?: string; saved?: string; error?: string; deleted?: string }> }) {
  const user = await currentUser();
  if (!user) redirect('/signin');
  const sp = await searchParams;

  const watches = await q(
    `SELECT w.*, p.slug, p.brand, p.model, p.configuration, p.is_example,
            (SELECT max(a.created_at) FROM alerts a WHERE a.watch_id = w.id AND a.email_status <> 'failed') AS last_alert_at
     FROM watches w JOIN products p ON p.id = w.product_id
     WHERE w.user_id = $1 AND w.deleted_at IS NULL ORDER BY w.created_at DESC`, [user.id]);
  const offers = watches.length ? await latestObservations(watches.map((w) => w.product_id)) : [];

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1>My watches</h1>
          <div className="muted small">Alerts go to <b>{user.email}</b></div>
        </div>
        <form action={signOut}><button className="secondary" type="submit">Sign out</button></form>
      </div>

      {sp.activated && Number(sp.activated) > 0 && (
        <div className="notice ok"><b>Your watch is active.</b> Below is the latest checked offer. We&rsquo;ll email you once when a confirmed offer meets your target.</div>
      )}
      {sp.saved && <div className="notice ok">Saved. Your watch is active.</div>}
      {sp.deleted && <div className="notice info">Watch deleted.</div>}
      {sp.error === 'target' && <div className="notice err">Enter a target in dollars, for example 400.</div>}
      {user.unsubscribed_at && (
        <div className="notice err spread">
          <span>You unsubscribed, so CartWise won&rsquo;t send you alerts.</span>
          <form action={resubscribe}><button type="submit" className="secondary">Turn alerts back on</button></form>
        </div>
      )}

      {watches.length === 0 && (
        <div className="card">You aren&rsquo;t watching anything yet. <Link href="/tracker">Pick a product</Link>.</div>
      )}

      {watches.map((w) => {
        const productOffers = offers.filter((o) => o.product_id === w.product_id);
        const status = w.status === 'active' ? (w.last_alert_at ? 'Alert sent' : 'Active') : w.status === 'paused' ? 'Paused' : 'Waiting for email confirmation';
        return (
          <div key={w.id} className="card stack" id={w.id}>
            <div className="spread">
              <div>
                <span className={`badge ${w.status === 'active' ? 'green' : 'amber'}`}>{status}</span>
                {w.is_example && <span className="badge amber" style={{ marginLeft: 6 }}>Example product</span>}
                <h2 style={{ margin: '8px 0 2px' }}><Link href={`/products/${w.slug}`} style={{ color: 'inherit' }}>{w.brand} {w.model}</Link></h2>
                <div className="muted small">{w.configuration} · New</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="muted tiny">Your target incl. shipping, before tax</div>
                <div className="price">{formatCents(w.target_cents)}</div>
                {w.pending_target_cents && <div className="tiny" style={{ color: 'var(--amber)' }}>Change to {formatCents(w.pending_target_cents)} waiting for email confirmation</div>}
              </div>
            </div>

            <OfferTable offers={productOffers}
              watch={{ targetCents: w.target_cents, condition: w.condition, lastAlertTotalCents: w.last_alert_total_cents }} />
            {w.last_alert_at && (
              <div className="muted small">
                Last alert {timeAgo(w.last_alert_at)} ({absTime(w.last_alert_at)}) at {formatCents(w.last_alert_total_cents)}.
                You&rsquo;ll only get another if the total drops lower.
              </div>
            )}

            <div className="row">
              <form action={updateTarget} className="row">
                <input type="hidden" name="id" value={w.id} />
                <div className="money" style={{ width: 130 }}>
                  <span>$</span><input name="target" type="text" inputMode="decimal" defaultValue={(w.target_cents / 100).toString()} aria-label="New target" />
                </div>
                <button type="submit" className="secondary">Change target</button>
              </form>
              {w.status !== 'pending' && (
                <form action={setPaused}>
                  <input type="hidden" name="id" value={w.id} />
                  <input type="hidden" name="pause" value={w.status === 'active' ? '1' : '0'} />
                  <button type="submit" className="secondary">{w.status === 'active' ? 'Pause' : 'Resume'}</button>
                </form>
              )}
              <form action={deleteWatch}>
                <input type="hidden" name="id" value={w.id} />
                <button type="submit" className="danger">Delete</button>
              </form>
            </div>
          </div>
        );
      })}
      <p className="muted tiny">{CHECK_CADENCE}</p>
    </div>
  );
}
