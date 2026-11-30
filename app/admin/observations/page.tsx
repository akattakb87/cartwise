import { q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { absTime, timeAgo } from '@/lib/format';
import { addObservation, runAll } from '../actions';

export default async function Observations({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const products = await q(`SELECT id, brand, model, configuration, is_example FROM products WHERE active ORDER BY is_example, brand, model`);
  const retailers = await q(`SELECT id, name, is_example FROM retailers ORDER BY is_example, name`);
  const recent = await q(
    `SELECT o.*, p.brand, p.model, r.name AS retailer FROM observations o
     JOIN products p ON p.id = o.product_id JOIN retailers r ON r.id = o.retailer_id
     ORDER BY o.created_at DESC LIMIT 40`);

  return (
    <>
      <h1>Record a price check</h1>
      <p className="muted small">
        Open the retailer listing, confirm it&rsquo;s the exact model and configuration, then record what you see. Saving runs the
        alert rules for that product right away. Never enter a price you didn&rsquo;t verify on the listing.
      </p>
      {sp.error && <div className="notice err">Check the price, shipping and offer URL (must start with http).</div>}
      {sp.checked && (
        <div className={`notice ${Number(sp.failed) ? 'err' : 'ok'}`}>
          Saved. Evaluated {sp.checked} active watch(es): {sp.sent} alert(s) sent{Number(sp.failed) ? `, ${sp.failed} failed (will retry next run)` : ''}.
        </div>
      )}
      {(!products.length || !retailers.length) && <div className="notice info">Add a product and a retailer under Products &amp; retailers first.</div>}

      <form action={addObservation} className="card stack">
        <div className="grid">
          <div><label>Product</label>
            <select name="product_id" required>{products.map((p) => <option key={p.id} value={p.id}>{p.brand} {p.model}, {p.configuration}{p.is_example ? ' (example)' : ''}</option>)}</select></div>
          <div><label>Retailer</label>
            <select name="retailer_id" required>{retailers.map((r) => <option key={r.id} value={r.id}>{r.name}{r.is_example ? ' (example)' : ''}</option>)}</select></div>
          <div><label>Seller shown on listing</label><input type="text" name="seller" placeholder="e.g. sold by the retailer" /></div>
          <div><label>Price (USD, before tax)</label><div className="money"><span>$</span><input type="text" name="price" required inputMode="decimal" /></div></div>
          <div><label>Shipping</label><div className="money"><span>$</span><input type="text" name="shipping" placeholder="0" inputMode="decimal" /></div>
            <label className="check small" style={{ marginTop: 6 }}><input type="checkbox" name="shipping_unknown" /> Shipping not shown / unknown</label></div>
          <div><label>Listed regular price (optional)</label><div className="money"><span>$</span><input type="text" name="regular_price" placeholder="strike-through price" inputMode="decimal" /></div>
            <div className="muted tiny">Only if the listing itself shows a was/regular price.</div></div>
          <div><label>Condition</label>
            <select name="condition" defaultValue="new"><option value="new">New</option><option value="renewed">Renewed / refurbished</option><option value="used">Used / open box</option></select></div>
        </div>
        <div><label>Offer URL</label><input type="url" name="offer_url" required placeholder="https://" /></div>
        <div className="grid">
          <label className="check"><input type="checkbox" name="exact_match" defaultChecked /> Exact model and configuration confirmed</label>
          <label className="check"><input type="checkbox" name="in_stock" defaultChecked /> In stock</label>
          <label className="check"><input type="checkbox" name="seller_approved" defaultChecked /> Seller is the retailer or approved</label>
          <label className="check"><input type="checkbox" name="requires_coupon" /> Price needs a coupon or membership</label>
          <label className="check"><input type="checkbox" name="is_example" /> Example data (not a real listing)</label>
        </div>
        <div className="grid">
          <div><label className="check"><input type="checkbox" name="now" defaultChecked /> Checked just now</label>
            <label className="small" style={{ marginTop: 8 }}>Or checked at (UTC)</label><input type="datetime-local" name="observed_at" /></div>
          <div><label>Note (optional)</label><input type="text" name="note" /></div>
        </div>
        <div className="row"><button type="submit">Save price check and evaluate</button></div>
      </form>

      <p className="small">Entering many prices for Black Friday? Use <a href="/admin/import">bulk CSV import</a>.</p>
      <form action={runAll}><button className="secondary" type="submit">Re-run alert rules for all watches</button></form>

      <h2>Recent price checks</h2>
      <table>
        <thead><tr><th>Product</th><th>Retailer</th><th>Price + ship</th><th>Flags</th><th>Checked</th></tr></thead>
        <tbody>
          {recent.map((o) => (
            <tr key={o.id}>
              <td>{o.brand} {o.model}{o.is_example && <> <span className="badge amber">Example</span></>}</td>
              <td>{o.retailer}<div className="muted tiny">{o.seller}</div></td>
              <td>{formatCents(o.price_cents)} + {o.shipping_cents === null ? '?' : formatCents(o.shipping_cents)}</td>
              <td className="tiny">
                {o.condition !== 'new' && <div>{o.condition}</div>}
                {!o.in_stock && <div>out of stock</div>}
                {!o.exact_match && <div>not exact match</div>}
                {!o.seller_approved && <div>seller not approved</div>}
                {o.requires_coupon && <div>coupon</div>}
              </td>
              <td title={absTime(o.observed_at)}>{timeAgo(o.observed_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
