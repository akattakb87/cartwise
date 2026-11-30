import Link from 'next/link';
import { q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { absTime, timeAgo } from '@/lib/format';
import { bestBuyConfigured, categoryFromPath, mapOffer, searchBestBuy, type BestBuyProduct } from '@/lib/sources/bestbuy';
import { addFromBestBuy, addFromKroger, runEbayNow, runKrogerNow, syncBestBuyNow } from '../actions';
import { ebayConfigured } from '@/lib/sources/ebay';
import { krogerConfigured, krogerSearch, mapKrogerProduct, type KrogerProduct } from '@/lib/sources/kroger';

export default async function Sources({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const configured = bestBuyConfigured();
  const query = (sp.q ?? '').trim().slice(0, 80);

  let results: BestBuyProduct[] = [];
  let searchError: string | null = null;
  if (configured && query) {
    try { results = await searchBestBuy(query); } catch (e: any) { searchError = String(e?.message ?? e); }
  }
  const linked = await q(`SELECT external_id, slug FROM products WHERE source = 'bestbuy' AND external_id IS NOT NULL`);
  const linkedSkus = new Map(linked.map((r) => [r.external_id, r.slug]));
  const syncs = await q(`SELECT * FROM source_syncs ORDER BY started_at DESC LIMIT 15`);
  const withGtin = Number((await q(`SELECT count(*) AS n FROM products WHERE active AND gtin IS NOT NULL`))[0].n);
  const feeds = Number((await q(`SELECT count(*) AS n FROM affiliate_feeds WHERE active`))[0].n);
  const ebayOn = ebayConfigured(), krogerOn = krogerConfigured();
  const kq = (sp.kq ?? '').trim().slice(0, 60);
  let kResults: KrogerProduct[] = []; let kError: string | null = null;
  if (krogerOn && kq) { try { kResults = await krogerSearch(kq); } catch (e: any) { kError = String(e?.message ?? e); } }
  const status = (on: boolean) => on ? <span className="badge green">Connected</span> : <span className="badge">Not set up</span>;

  return (
    <>
      <h1>Live price sources</h1>
      <p className="muted small" style={{ maxWidth: 800 }}>
        CartWise gets automatic prices only from official retailer APIs and affiliate feeds, never by scraping websites. eBay, Kroger and
        affiliate feeds find your products by <b>barcode</b> (UPC/EAN), so give products a barcode under Products &amp; retailers.
        {' '}<b>{withGtin}</b> active product{withGtin === 1 ? ' has' : 's have'} a barcode.
      </p>
      <table>
        <thead><tr><th>Source</th><th>Status</th><th>Updates</th><th>How products are matched</th></tr></thead>
        <tbody>
          <tr><td><a href="#bestbuy">Best Buy</a></td><td>{status(configured)}</td><td>Every hour</td><td>Added by SKU below</td></tr>
          <tr><td><a href="#ebay">eBay</a></td><td>{status(ebayOn)}</td><td>Every 3 hours</td><td>Barcode → new, Buy It Now, trusted sellers</td></tr>
          <tr><td><a href="#kroger">Kroger</a> (groceries)</td><td>{status(krogerOn)}</td><td>Every 6 hours</td><td>Barcode → price at your Kroger store</td></tr>
          <tr><td><Link href="/admin/feeds">Affiliate feeds</Link> (Walmart and Target via Impact, CJ, Awin, Rakuten)</td><td>{feeds ? <span className="badge green">{feeds} active</span> : <span className="badge">None yet</span>}</td><td>Daily</td><td>Barcode column in the feed</td></tr>
          <tr><td>Amazon</td><td><span className="badge">Not available yet</span></td><td>—</td><td className="small">Creators API requires an Amazon Associates account with 10 sales in 30 days</td></tr>
        </tbody>
      </table>

      <h2 id="bestbuy">Best Buy</h2>

      {!configured ? (
        <div className="card stack">
          <h2 style={{ marginTop: 0 }}>Connect the Best Buy API</h2>
          <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Request a free key at <a href="https://developer.bestbuy.com" target="_blank" rel="noopener">developer.bestbuy.com</a>. Best Buy requires a
              company or domain email address (not Gmail and similar).</li>
            <li>In Vercel → cartwise → Settings → Environment Variables, add <code>BESTBUY_API_KEY</code> as a <b>Secret</b>.</li>
            <li>Redeploy. This page then lets you search Best Buy and add products, and the hourly job keeps their prices current.</li>
          </ol>
          <p className="tiny muted" style={{ margin: 0 }}>Limits per Best Buy&rsquo;s terms: 5 calls per second, 50,000 per day. Hourly sync uses one call per 100 products.</p>
        </div>
      ) : (
        <>
          {sp.added && <div className="notice ok">Added. <Link href={`/products/${sp.added}`}>View the product page</Link>.</div>}
          {sp.synced && <div className={`notice ${sp.error ? 'err' : 'ok'}`}>Sync finished: {sp.synced.replace('/', ' price checks for ')} linked products, {sp.alerts} alert(s) sent.{sp.error ? ` Error: ${sp.error}` : ''}</div>}
          {sp.error && !sp.synced && <div className="notice err">{sp.error === 'sku' ? 'That is not a valid Best Buy SKU.' : sp.error}</div>}

          <div className="spread">
            <form action="/admin/sources" method="get" className="row" style={{ flex: '1 1 420px' }}>
              <input type="text" name="q" defaultValue={query} placeholder="Search Best Buy, e.g. sony wh-1000xm5" style={{ flex: 1 }} />
              <button type="submit">Search</button>
            </form>
            <form action={syncBestBuyNow}><button type="submit" className="secondary">Sync all {linked.length} linked product{linked.length === 1 ? '' : 's'} now</button></form>
          </div>

          {searchError && <div className="notice err">{searchError}</div>}
          {query && !searchError && (
            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
              <table>
                <thead><tr><th></th><th>Product</th><th>Price now</th><th>Shipping</th><th>Online</th><th>Add as category</th></tr></thead>
                <tbody>
                  {results.length === 0 && <tr><td colSpan={6} className="muted">No results.</td></tr>}
                  {results.map((p) => {
                    const o = mapOffer(p);
                    const slug = linkedSkus.get(String(p.sku));
                    return (
                      <tr key={p.sku}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <td>{p.image && <img src={p.image} alt="" style={{ width: 56, height: 56, objectFit: 'contain' }} />}</td>
                        <td><b>{p.name}</b><div className="tiny muted">{p.manufacturer} · model {p.modelNumber ?? '—'} · SKU {p.sku}</div></td>
                        <td>{o ? formatCents(o.priceCents) : '—'}{o?.regularPriceCents ? <div className="tiny muted">was <s>{formatCents(o.regularPriceCents)}</s></div> : null}</td>
                        <td className="small">{o ? (o.shippingCents === null ? 'Unknown' : o.shippingCents === 0 ? 'Free' : formatCents(o.shippingCents)) : '—'}</td>
                        <td className="small">{p.onlineAvailability ? 'Yes' : 'No'}</td>
                        <td>
                          {slug ? <Link href={`/products/${slug}`} className="small">Added ✓</Link> : (
                            <form action={addFromBestBuy} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                              <input type="hidden" name="sku" value={String(p.sku)} />
                              <input type="hidden" name="q" value={query} />
                              <input type="text" name="category" defaultValue={categoryFromPath(p.categoryPath)} style={{ width: 140 }} aria-label="Category" />
                              <button type="submit">Add</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h2 id="ebay">eBay</h2>
      {!ebayOn ? (
        <div className="card small">
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>Join the free eBay Developers Program at <a href="https://developer.ebay.com" target="_blank" rel="noopener">developer.ebay.com</a> (use a business email) and create a <b>Production</b> keyset.</li>
            <li>Add <code>EBAY_CLIENT_ID</code> (App ID) and <code>EBAY_CLIENT_SECRET</code> (Cert ID) in Vercel as Secrets. Optional: <code>EBAY_AFFILIATE_CAMPAIGN_ID</code> from the eBay Partner Network for commission links.</li>
            <li>Redeploy. Every product with a barcode is then checked every 3 hours: new condition, Buy It Now, shipped to the US, from sellers with at least 98% positive feedback and 100+ ratings. Calculated shipping counts as unknown, so those listings aren&rsquo;t shown as deals.</li>
          </ol>
        </div>
      ) : (
        <div className="row">
          <form action={runEbayNow}><button type="submit" className="secondary">Check eBay for all {withGtin} products with a barcode now</button></form>
          {sp.ran === 'ebay' && <span className={`notice ${sp.error ? 'err' : 'ok'}`}>Saved {sp.saved} eBay price checks for {sp.of} products, {sp.alerts} alert(s).{sp.error ? ` Error: ${sp.error}` : ''}</span>}
        </div>
      )}

      <h2 id="kroger">Kroger (groceries)</h2>
      {!krogerOn ? (
        <div className="card small">
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>Register an app at <a href="https://developer.kroger.com" target="_blank" rel="noopener">developer.kroger.com</a> (Public API, scope <code>product.compact</code>).</li>
            <li>Add <code>KROGER_CLIENT_ID</code> and <code>KROGER_CLIENT_SECRET</code> as Secrets, and <code>KROGER_LOCATION_ID</code>: the 8-character store ID whose prices you&rsquo;ll show. Kroger prices differ by store.</li>
            <li>Redeploy. Search Kroger here to add groceries; products with a barcode are re-priced every 6 hours. Prices are labeled as pickup/in-store prices at that store.</li>
          </ol>
        </div>
      ) : (
        <>
          {sp.kadded && <div className="notice ok">Added. <Link href={`/products/${sp.kadded}`}>View product</Link>.</div>}
          {sp.kerror && <div className="notice err">{sp.kerror}</div>}
          {sp.ran === 'kroger' && <div className={`notice ${sp.error ? 'err' : 'ok'}`}>Saved {sp.saved} Kroger price checks for {sp.of} products, {sp.alerts} alert(s).{sp.error ? ` Error: ${sp.error}` : ''}</div>}
          <div className="spread">
            <form action="/admin/sources#kroger" method="get" className="row" style={{ flex: '1 1 420px' }}>
              <input type="text" name="kq" defaultValue={kq} placeholder="Search Kroger, e.g. coffee" style={{ flex: 1 }} />
              <button type="submit">Search</button>
            </form>
            <form action={runKrogerNow}><button type="submit" className="secondary">Re-price all at Kroger now</button></form>
          </div>
          {kError && <div className="notice err">{kError}</div>}
          {kq && !kError && (
            <table>
              <thead><tr><th>Item</th><th>Price at store</th><th>Available</th><th></th></tr></thead>
              <tbody>
                {kResults.length === 0 && <tr><td colSpan={4} className="muted">No results.</td></tr>}
                {kResults.map((p) => { const o = mapKrogerProduct(p); return (
                  <tr key={p.productId}>
                    <td><b>{p.description}</b><div className="tiny muted">{p.brand} · UPC {p.upc ?? p.productId}</div></td>
                    <td>{o ? formatCents(o.priceCents) : 'No price'}{o?.regularPriceCents ? <div className="tiny muted">was <s>{formatCents(o.regularPriceCents)}</s></div> : null}</td>
                    <td className="small">{o?.inStock ? 'Yes' : 'No'}</td>
                    <td><form action={addFromKroger} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <input type="hidden" name="productId" value={p.productId} /><input type="hidden" name="kq" value={kq} />
                      <input type="text" name="category" defaultValue="grocery" style={{ width: 110 }} aria-label="Category" />
                      <button type="submit">Add</button></form></td>
                  </tr>); })}
              </tbody>
            </table>
          )}
        </>
      )}

      <h2>Recent syncs</h2>
      {syncs.length === 0 ? <p className="muted small">None yet.</p> : (
        <table>
          <thead><tr><th>Source</th><th>Started</th><th>Products</th><th>Price checks saved</th><th>Status</th></tr></thead>
          <tbody>{syncs.map((r) => (
            <tr key={r.id}>
              <td className="small">{r.source}</td>
              <td className="small" title={absTime(r.started_at)}>{timeAgo(r.started_at)}</td>
              <td>{r.products}</td><td>{r.observations}</td>
              <td>{r.error ? <span className="badge red" title={r.error}>Failed</span> : r.finished_at ? <span className="badge green">OK</span> : <span className="badge">Running</span>}
                {r.error && <div className="tiny" style={{ color: 'var(--red)' }}>{r.error}</div>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </>
  );
}
