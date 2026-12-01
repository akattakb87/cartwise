import Link from 'next/link';
import { storesWithCounts } from '@/lib/feed';

export const dynamic = 'force-dynamic';

export default async function Stores() {
  const stores = (await storesWithCounts()).filter((s) => s.deals + s.coupons > 0 || !s.is_example);
  const byLetter = new Map<string, typeof stores>();
  for (const s of stores) {
    const k = /[a-z]/i.test(s.name[0]) ? s.name[0].toUpperCase() : '#';
    byLetter.set(k, [...(byLetter.get(k) ?? []), s]);
  }
  return (
    <div className="stack">
      <h1>Stores</h1>
      <p className="lead small">Deals and coupon codes by retailer.</p>
      {stores.length === 0 && <div className="card muted">No stores yet.</div>}
      {[...byLetter.entries()].sort().map(([letter, list]) => (
        <section key={letter}>
          <h2 style={{ marginTop: 8 }}>{letter}</h2>
          <div className="store-grid">
            {list.map((s) => (
              <Link key={s.slug} href={`/stores/${s.slug}`} className="card store-card">
                <b>{s.name}</b>{s.is_example && <span className="badge amber" style={{ marginLeft: 6 }}>Example</span>}
                <div className="tiny muted">{s.deals} deal{s.deals === 1 ? '' : 's'} · {s.coupons} coupon{s.coupons === 1 ? '' : 's'}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
