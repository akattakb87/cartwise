import { one, q } from '@/lib/db';
import { timeAgo } from '@/lib/format';
import TzOffset from '@/components/TzOffset';
import { couponAction, saveCoupon } from '../actions';

export default async function AdminCoupons({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const edit = sp.edit ? await one(`SELECT * FROM coupons WHERE id = $1`, [sp.edit]) : null;
  const retailers = await q(`SELECT id, name FROM retailers ORDER BY name`);
  const coupons = await q(`SELECT c.*, r.name AS retailer_name, (SELECT count(*)::int FROM outbound_clicks o WHERE o.coupon_id = c.id) AS clicks
    FROM coupons c JOIN retailers r ON r.id = c.retailer_id ORDER BY c.status = 'expired', c.created_at DESC LIMIT 300`);
  const v = (k: string) => (edit ? edit[k] ?? '' : '');
  return (
    <>
      <h1>Coupons</h1>
      <p className="muted small">Add promo codes (or code-free sales) by store. Tick <b>Verified now</b> when you&rsquo;ve confirmed a code works; the site shows that date.</p>
      {sp.error === 'fields' && <div className="notice err">Title and a store link (https://…) are required.</div>}
      {sp.error === 'store' && <div className="notice err">Pick a store or enter a new store name.</div>}
      {sp.saved && <div className="notice ok">Saved.</div>}
      <form action={saveCoupon} className="card stack">
        <h2 style={{ marginTop: 0 }}>{edit ? 'Edit coupon' : 'Add a coupon'}</h2>
        {edit && <input type="hidden" name="id" value={edit.id} />}
        <TzOffset />
        <div className="grid">
          <div><label>Store</label>
            <select name="retailer_id" defaultValue={v('retailer_id') || 'new'}>
              <option value="new">+ New store…</option>
              {retailers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select></div>
          <div><label>New store name</label><input type="text" name="new_retailer" placeholder="only if “New store”" /></div>
          <div><label>New store website</label><input type="url" name="new_retailer_url" placeholder="https://" /></div>
        </div>
        <div className="grid">
          <div><label>Offer</label><input type="text" name="title" required defaultValue={v('title')} placeholder="20% off sitewide" /></div>
          <div><label>Code (blank = no code needed)</label><input type="text" name="code" defaultValue={v('code')} /></div>
          <div><label>Ends at (your time, optional)</label><input type="datetime-local" name="expires_at" defaultValue={edit?.expires_at ? new Date(edit.expires_at).toISOString().slice(0, 16) : ''} /></div>
        </div>
        <div><label>Store link (affiliate link if you have one)</label><input type="url" name="url" required defaultValue={v('url')} placeholder="https://" /></div>
        <div><label>Terms</label><input type="text" name="description" defaultValue={v('description')} placeholder="Min. order $50; excludes clearance; new customers only…" /></div>
        <label className="check"><input type="checkbox" name="verified_now" /> Verified now (I confirmed this code works)</label>
        <div className="row">
          <button type="submit" name="status" value="published">{edit ? 'Save' : 'Publish coupon'}</button>
          <button type="submit" name="status" value="draft" className="secondary">Save as draft</button>
        </div>
      </form>
      <h2>All coupons</h2>
      <table>
        <thead><tr><th>Coupon</th><th>Code</th><th>Status</th><th>Clicks</th><th></th></tr></thead>
        <tbody>
          {coupons.length === 0 && <tr><td colSpan={5} className="muted">No coupons yet.</td></tr>}
          {coupons.map((c) => (
            <tr key={c.id} style={c.status === 'expired' ? { opacity: 0.55 } : undefined}>
              <td><b>{c.retailer_name}</b>: {c.title}<div className="tiny muted">{c.verified_at ? `verified ${timeAgo(c.verified_at)}` : 'not verified'}{c.expires_at ? ` · ends ${new Date(c.expires_at).toLocaleDateString()}` : ''}{c.is_example ? ' · example' : ''}</div></td>
              <td><code>{c.code ?? '—'}</code></td>
              <td><span className={`badge ${c.status === 'published' ? 'green' : 'amber'}`}>{c.status}</span></td>
              <td>{c.clicks}</td>
              <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <a className="small" href={`/admin/coupons?edit=${c.id}`}>Edit</a>
                {['verify', c.status === 'published' ? 'expire' : 'publish', 'delete'].map((act) => (
                  <form key={act} action={couponAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="act" value={act} />
                    <button className="link" type="submit" style={act === 'delete' ? { color: 'var(--red)' } : undefined}>{act[0].toUpperCase() + act.slice(1)}</button></form>
                ))}
              </div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
