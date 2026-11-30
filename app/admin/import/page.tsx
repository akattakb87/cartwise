import ImportForm from './ImportForm';
import { importPrices, importProducts } from './actions';

const PRODUCT_EXAMPLE = `brand,model,configuration,category,gtin,description
Example,TV 65,"65-inch, 2025 model",tv,,Synthetic example row
Example,Buds Pro,"noise cancelling, black",headphones,,`;

const PRICE_EXAMPLE = `product,retailer,price,shipping,regular_price,in_stock,exact_match,seller,url,checked_at
example-tv-65-65-inch-2025-model,Example Store,899.99,free,1299.99,yes,yes,Example Store,https://example.com/tv,
example-buds-pro-noise-cancelling-black,Other Store,149,4.99,,yes,yes,Other Store,https://example.com/buds,2026-11-28T15:00Z`;

export default function ImportPage() {
  return (
    <>
      <h1>Bulk import</h1>
      <p className="muted small" style={{ maxWidth: 760 }}>
        Paste CSV (with a header row) from a spreadsheet. Each import is all-or-nothing: if any row has a problem, nothing is saved and
        every problem is listed. Only record prices you verified on the listing.
      </p>

      <div className="card stack">
        <h2 style={{ marginTop: 0 }}>1. Products</h2>
        <p className="small muted">Columns: <code>brand, model, configuration, category</code>, optional <code>gtin</code> (UPC/EAN barcode, which links eBay, Kroger and affiliate-feed prices automatically) and <code>description</code>. The configuration is what makes a product exact
          (size, color, bundle). Re-importing the same brand/model/configuration updates it rather than duplicating it.</p>
        <ImportForm action={importProducts} placeholder={PRODUCT_EXAMPLE} button="Import products" />
      </div>

      <div className="card stack">
        <h2 style={{ marginTop: 0 }}>2. Price checks</h2>
        <p className="small muted">
          Required: <code>product</code> (slug from Products &amp; retailers), <code>retailer</code> (name or slug; new names are created),
          <code> price</code>, <code>url</code>. Optional: <code>shipping</code> (<b>blank = unknown</b>, so that offer never counts as a deal;
          <code>free</code> or <code>0</code> = free), <code>regular_price</code> (only if the listing shows a was/regular price),
          <code> in_stock</code>, <code>exact_match</code>, <code>seller_approved</code> (default yes), <code>coupon</code> (default no),
          <code> condition</code> (new/renewed/used), <code>seller</code>, <code>checked_at</code> (UTC; blank = now).
        </p>
        <ImportForm action={importPrices} placeholder={PRICE_EXAMPLE} button="Import price checks" />
      </div>
    </>
  );
}
