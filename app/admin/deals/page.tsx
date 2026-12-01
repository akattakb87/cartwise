import Link from 'next/link';
import { one, q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { timeAgo } from '@/lib/format';
import { CATEGORY_LABELS } from '@/lib/deals';
import { autoDealMinPct } from '@/lib/autodeals';
import TzOffset from '@/components/TzOffset';
import { deleteDeal, saveDeal, setDealStatus } from '../actions';

const ERR: Record<string, string> = {
  fields: 'Title and a deal URL (https://…) are required.', store: 'Pick a store or enter a new store name.',
  price: 'Prices must be dollar amounts like 49.99.', image: 'Image URL must start with https://', product: 'No tracked product has that slug.',
};

const toLocalInput = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 16) : '');

export default async function AdminDeals({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const edit = sp.edit ? await one(`SELECT d.*, p.slug AS product_slug FROM deals d LEFT JOIN products p ON p.id = d.product_id WHERE d.id = $1 AND d.source = 'editor'`, [sp.edit]) : null;
  const retailers = await q(`SELECT id, name FROM retailers ORDER BY name`);
  const deals = await q(`SELECT d.*, r.name AS retailer_name,
      (SELECT count(*)::int FROM outbound_clicks c WHERE c.deal_id = d.id) AS clicks
    FROM deals d JOIN retailers r ON r.id = d.retailer_id ORDER BY d.status = 'expired', d.posted_at DESC LIMIT 200`);
  const v = (k: string) => (edit ? edit[k] ?? '' : '');
  return (
    <>
      <h1>Deals</h1>
      <p className="muted small" style={{ maxWidth: 820 }}>
        Post deals by hand here. Verified price drops of {autoDealMinPct()}% or more below a retailer&rsquo;s listed regular price are posted automatically
        (marked <b>auto</b>), updated as prices move, and expired when they stop qualifying. Use your affiliate link as the deal URL where you have one.
      </p>
      {sp.error && ERR[sp.error] && <div className="notice err">{ERR[sp.error]}</div>}
      {sp.saved && <div className="notice ok">{sp.saved === 'draft' ? 'Saved as a draft.' : 'Published.'}</div>}

      <form action={saveDeal} className="card stack" id="form">
        <h2 style={{ marginTop: 0 }}>{edit ? 'Edit deal' : 'Post a deal'}</h2>
        {edit && <input type="hidden" name="id" value={edit.id} />}
        <TzOffset />
        <div><label>Title</label><input type="text" name="title" required defaultValue={v('title')} placeholder="Brand Model 65&quot; 4K TV for $449 at Store" /></div>
        <div className="grid">
          <div><label>Store</label>
            <select name="retailer_id" defaultValue={v('retailer_id') || 'new'}>
              <option value="new">+ New store…</option>
              {retailers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select></div>
          <div><label>New store name</label><input type="text" name="new_retailer" placeholder="only if “New store”" /></div>
          <div><label>New store website</label><input type="url" name="new_retailer_url" placeholder="https://" /></div>
        </div>
        <div><label>Deal URL (affiliate link if you have one)</label><input type="url" name="url" required defaultValue={v('url')} placeholder="https://" /></div>
        <div className="grid">
          <div><label>Price</label><div className="money"><span>$</span><input type="text" name="price" inputMode="decimal" defaultValue={edit?.price_cents != null ? (edit.price_cents / 100).toFixed(2) : ''} /></div></div>
          <div><label>Listed regular price</label><div className="money"><span>$</span><input type="text" name="regular_price" inputMode="decimal" defaultValue={edit?.regular_price_cents ? (edit.regular_price_cents / 100).toFixed(2) : ''} placeholder="as shown by the store" /></div></div>
          <div><label>Shipping note</label><input type="text" name="shipping_note" defaultValue={v('shipping_note')} placeholder="Free shipping / Free store pickup" /></div>
          <div><label>Coupon code</label><input type="text" name="coupon_code" defaultValue={v('coupon_code')} placeholder="optional" /></div>
          <div><label>Category</label><input type="text" name="category" list="dealcats" defaultValue={v('category')} placeholder="tv, laptop, kitchen…" />
            <datalist id="dealcats">{[...Object.keys(CATEGORY_LABELS), 'apparel', 'home', 'toys', 'beauty', 'grocery', 'freebies', 'travel', 'tools'].map((c) => <option key={c} value={c} />)}</datalist></div>
          <div><label>Ends at (your time, optional)</label><input type="datetime-local" name="expires_at" defaultValue={toLocalInput(edit?.expires_at ?? null)} /></div>
        </div>
        <div className="grid">
          <div><label>Image URL (https, optional)</label><input type="url" name="image_url" defaultValue={v('image_url')} placeholder="Use the store's or your own product image" /></div>
          <div><label>Link to tracked product (slug, optional)</label><input type="text" name="product_slug" defaultValue={v('product_slug')} placeholder="adds “Compare & track price”" /></div>
        </div>
        <div><label>Details</label><textarea name="description" defaultValue={v('description')} placeholder="What's included, how to get the price (clip coupon, add to cart, in-store only…), limits." /></div>
        <label className="check"><input type="checkbox" name="is_freebie" defaultChecked={!!edit?.is_freebie} /> Freebie (shows in Free stuff; price $0)</label>
        <div className="row">
          <button type="submit" name="status" value="published">{edit ? 'Save & publish' : 'Publish deal'}</button>
          <button type="submit" name="status" value="draft" className="secondary">Save as draft</button>
          {edit && <Link href="/admin/deals" className="small">Cancel editing</Link>}
        </div>
      </form>

      <h2>All deals</h2>
      <table>
        <thead><tr><th>Deal</th><th>Price</th><th>Status</th><th>Clicks</th><th></th></tr></thead>
        <tbody>
          {deals.length === 0 && <tr><td colSpan={5} className="muted">No deals yet.</td></tr>}
          {deals.map((d) => (
            <tr key={d.id} style={d.status === 'expired' ? { opacity: 0.55 } : undefined}>
              <td>
                <Link href={`/deals/${d.slug}`}><b>{d.title}</b></Link>
                <div className="tiny muted">{d.retailer_name} · {d.category} · {d.source === 'auto' ? 'auto' : 'editor'} · posted {timeAgo(d.posted_at)}{d.coupon_code ? ` · code ${d.coupon_code}` : ''}{d.is_example ? ' · example' : ''}</div>
              </td>
              <td>{d.is_freebie || d.price_cents === 0 ? 'FREE' : d.price_cents != null ? formatCents(d.price_cents) : '—'}</td>
              <td><span className={`badge ${d.status === 'published' ? 'green' : d.status === 'draft' ? '' : 'amber'}`}>{d.status}</span></td>
              <td>{d.clicks}</td>
              <td>
                <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                  {d.source === 'editor' && <Link href={`/admin/deals?edit=${d.id}#form`} className="small">Edit</Link>}
                  {d.status !== 'expired' && <form action={setDealStatus}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="status" value="expired" /><button className="link" type="submit">Expire</button></form>}
                  {d.status !== 'published' && <form action={setDealStatus}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="status" value="published" /><button className="link" type="submit">Publish</button></form>}
                  {d.source === 'editor' && <form action={deleteDeal}><input type="hidden" name="id" value={d.id} /><button className="link" type="submit" style={{ color: 'var(--red)' }}>Delete</button></form>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
