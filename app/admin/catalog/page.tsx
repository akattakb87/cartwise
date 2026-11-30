import Link from 'next/link';
import { q } from '@/lib/db';
import { addProduct, addRetailer, setGtin, toggleProduct } from '../actions';
import { CATEGORY_LABELS, categoryLabel } from '@/lib/deals';

export default async function Catalog({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const products = await q(`SELECT p.*, (SELECT count(*) FROM watches w WHERE w.product_id = p.id AND w.deleted_at IS NULL) AS watches
                            FROM products p ORDER BY p.is_example, p.brand, p.model`);
  const retailers = await q(`SELECT * FROM retailers ORDER BY is_example, name`);
  return (
    <>
      <h1>Products &amp; retailers</h1>
      {error === 'gtin' ? <div className="notice err">That barcode isn&rsquo;t a valid UPC/EAN/GTIN (check the digits).</div>
        : error && <div className="notice err">Fill in all required fields.</div>}
      <p className="muted small">The <b>barcode (UPC/EAN)</b> lets CartWise find the same product at eBay, Kroger and in affiliate feeds automatically.</p>
      <h2>Products</h2>
      <table>
        <thead><tr><th>Product</th><th>Slug (for CSV)</th><th>Category</th><th>Barcode</th><th>Watches</th><th></th></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td><Link href={`/products/${p.slug}`}>{p.brand} {p.model}</Link> {p.is_example && <span className="badge amber">Example</span>}
                {!p.active && <span className="badge">Hidden</span>}</td>
              <td className="tiny"><code>{p.slug}</code><div className="muted">{p.configuration}</div></td><td>{categoryLabel(p.category)}</td>
              <td><form action={setGtin} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <input type="hidden" name="id" value={p.id} />
                <input type="text" name="gtin" defaultValue={p.gtin ?? ''} placeholder="UPC/EAN" style={{ width: 150, padding: '6px 8px' }} aria-label="Barcode" />
                <button type="submit" className="link">Save</button></form></td>
              <td>{p.watches}</td>
              <td><form action={toggleProduct}><input type="hidden" name="id" value={p.id} /><button className="link" type="submit">{p.active ? 'Hide' : 'Show'}</button></form></td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={addProduct} className="card stack">
        <h3>Add a product</h3>
        <div className="grid">
          <div><label>Brand</label><input type="text" name="brand" required /></div>
          <div><label>Model</label><input type="text" name="model" required /></div>
          <div><label>Exact configuration</label><input type="text" name="configuration" required placeholder="e.g. 65-inch, 2025 model" /></div>
          <div><label>Barcode (UPC/EAN, optional)</label><input type="text" name="gtin" inputMode="numeric" placeholder="e.g. 027242923232" /></div>
          <div><label>Category</label><input type="text" name="category" list="cats" required placeholder="tv, headphones, laptop…" />
            <datalist id="cats">{Object.keys(CATEGORY_LABELS).map((c) => <option key={c} value={c} />)}</datalist></div>
        </div>
        <div><label>Short description (optional)</label><input type="text" name="description" /></div>
        <label className="check"><input type="checkbox" name="is_example" /> Example product (synthetic)</label>
        <div><button type="submit">Add product</button></div>
      </form>

      <h2>Retailers</h2>
      <table>
        <thead><tr><th>Retailer</th><th>Slug (for CSV)</th><th>How prices are obtained</th></tr></thead>
        <tbody>{retailers.map((r) => <tr key={r.id}><td>{r.name} {r.is_example && <span className="badge amber">Example</span>}</td><td className="tiny"><code>{r.slug}</code></td><td>{r.data_basis}</td></tr>)}</tbody>
      </table>
      <form action={addRetailer} className="card stack">
        <h3>Add a retailer</h3>
        <div className="grid">
          <div><label>Name</label><input type="text" name="name" required /></div>
          <div><label>How prices are obtained</label><input type="text" name="data_basis" placeholder="Manual check of public listing" /></div>
        </div>
        <label className="check"><input type="checkbox" name="is_example" /> Example retailer (synthetic)</label>
        <div><button type="submit">Add retailer</button></div>
      </form>
    </>
  );
}
