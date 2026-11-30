import Link from 'next/link';
import { q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { absTime, timeAgo } from '@/lib/format';
import { bestBuyConfigured, categoryFromPath, mapOffer, searchBestBuy, type BestBuyProduct } from '@/lib/sources/bestbuy';
import { addFromBestBuy, syncBestBuyNow } from '../actions';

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
  const syncs = await q(`SELECT * FROM source_syncs WHERE source = 'bestbuy' ORDER BY started_at DESC LIMIT 8`);

  return (
    <>
      <h1>Live prices from Best Buy</h1>
      <p className="muted small" style={{ maxWidth: 780 }}>
        CartWise gets automatic prices only from official retailer APIs, never by scraping sites. Products you add here are linked by
        Best Buy SKU, so they&rsquo;re an exact match by definition. Their price, regular price, shipping and online availability update every hour.
      </p>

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

      <h2>Recent syncs</h2>
      {syncs.length === 0 ? <p className="muted small">None yet.</p> : (
        <table>
          <thead><tr><th>Started</th><th>Linked products</th><th>Price checks saved</th><th>Status</th></tr></thead>
          <tbody>{syncs.map((r) => (
            <tr key={r.id}>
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
