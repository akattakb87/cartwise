import { q } from '@/lib/db';
import { absTime, timeAgo } from '@/lib/format';
import { NETWORKS } from '@/lib/sources/feeds';
import { addFeed, deleteFeed, runFeedNow, toggleFeed } from '../actions';

export default async function Feeds({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const feeds = await q(`SELECT * FROM affiliate_feeds ORDER BY created_at`);
  const withGtin = Number((await q(`SELECT count(*) AS n FROM products WHERE active AND gtin IS NOT NULL`))[0].n);
  return (
    <>
      <h1>Affiliate feeds</h1>
      <p className="muted small" style={{ maxWidth: 820 }}>
        Affiliate networks give approved publishers a product feed from each retailer: price, sale price, shipping, stock and a commission-tracked link.
        This is the permitted way to get <b>Walmart</b> and <b>Target</b> (both through Impact), plus thousands of stores on <b>CJ</b>, <b>Awin</b> and <b>Rakuten</b>.
        CartWise downloads each feed daily (CSV, TSV or pipe-delimited, gzip OK), matches rows to your products by <b>barcode</b>
        ({withGtin} products have one), and records the cheapest in-stock offer per product. Unknown stock or shipping never counts as a deal.
      </p>
      {sp.error && <div className="notice err">Fill in name, retailer and a feed URL starting with https://.</div>}
      {sp.added && <div className="notice ok">Feed added. Click <b>Run now</b> to test it.</div>}

      {feeds.length > 0 && (
        <table>
          <thead><tr><th>Feed</th><th>Retailer</th><th>Last run</th><th>Result</th><th></th></tr></thead>
          <tbody>{feeds.map((f) => (
            <tr key={f.id} style={f.active ? undefined : { opacity: 0.55 }}>
              <td><b>{f.name}</b><div className="tiny muted">{NETWORKS[f.network] ?? f.network}{Object.keys(f.mapping ?? {}).length ? ' · custom columns' : ''}</div></td>
              <td>{f.retailer_name}</td>
              <td className="small" title={f.last_run_at ? absTime(f.last_run_at) : ''}>{f.last_run_at ? timeAgo(f.last_run_at) : 'Never'}</td>
              <td className="small" style={f.last_status?.startsWith('Error') ? { color: 'var(--red)' } : undefined}>{f.last_status ?? '—'}</td>
              <td>
                <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  <form action={runFeedNow}><input type="hidden" name="id" value={f.id} /><button type="submit">Run now</button></form>
                  <form action={toggleFeed}><input type="hidden" name="id" value={f.id} /><button type="submit" className="link">{f.active ? 'Pause' : 'Resume'}</button></form>
                  <form action={deleteFeed}><input type="hidden" name="id" value={f.id} /><button type="submit" className="link" style={{ color: 'var(--red)' }}>Delete</button></form>
                </div>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}

      <form action={addFeed} className="card stack">
        <h2 style={{ marginTop: 0 }}>Add a feed</h2>
        <div className="grid">
          <div><label>Name</label><input type="text" name="name" required placeholder="Walmart US (Impact)" /></div>
          <div><label>Retailer shown to shoppers</label><input type="text" name="retailer_name" required placeholder="Walmart" /></div>
          <div><label>Network</label>
            <select name="network" defaultValue="impact">{Object.entries(NETWORKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        <div>
          <label>Feed download URL</label>
          <input type="url" name="url" required placeholder="https://… (from your network's product catalog / datafeed page)" />
          <div className="muted tiny">Networks give each publisher a private download link, often with a key in it. It&rsquo;s stored in your database and only used by the daily job.</div>
        </div>
        <details>
          <summary className="small">Column overrides (only if auto-detection fails)</summary>
          <p className="tiny muted">CartWise recognizes common headers (gtin/upc/ean, sale_price/price/search_price, link/url/aw_deep_link, availability/in_stock, shipping/delivery_cost…). Enter the exact header names from your feed to override.</p>
          <div className="grid">
            {['gtin', 'price', 'regular', 'url', 'availability', 'shipping', 'condition'].map((k) => (
              <div key={k}><label className="small">{k === 'regular' ? 'Regular / list price' : k === 'gtin' ? 'Barcode (GTIN/UPC/EAN)' : k[0].toUpperCase() + k.slice(1)}</label>
                <input type="text" name={`col_${k}`} placeholder="auto" /></div>
            ))}
          </div>
        </details>
        <div><button type="submit">Add feed</button></div>
      </form>

      <div className="card small">
        <b>Where to get feeds</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          <li><b>Walmart, Target</b>: join <a href="https://impact.com" target="_blank" rel="noopener">Impact</a> as a publisher, apply to each brand, then use its product catalog download.</li>
          <li><b>CJ Affiliate</b>: after advertiser approval, create a product feed export (Google-Shopping format works).</li>
          <li><b>Awin</b>: Toolbox → Create-a-Feed gives a CSV/gzip download URL.</li>
          <li><b>Rakuten Advertising</b>: product feeds per advertiser (export or convert to CSV).</li>
        </ul>
        <p className="tiny muted" style={{ marginBottom: 0 }}>Feed links are affiliate links, so CartWise may earn a commission; the site footer discloses this.</p>
      </div>
    </>
  );
}
