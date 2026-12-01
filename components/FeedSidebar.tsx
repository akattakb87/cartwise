import Link from 'next/link';
import { categoryLabel } from '@/lib/deals';
import { dealCategories, listCoupons, storesWithCounts } from '@/lib/feed';

export default async function FeedSidebar() {
  const [stores, cats, coupons] = await Promise.all([storesWithCounts(), dealCategories(), listCoupons({ limit: 5 })]);
  const topStores = stores.filter((s) => s.deals + s.coupons > 0).sort((a, b) => b.deals + b.coupons - (a.deals + a.coupons)).slice(0, 10);
  return (
    <aside className="sidebar stack">
      <div className="card">
        <h3>Never miss a price drop</h3>
        <p className="small muted" style={{ margin: '6px 0 10px' }}>Pick the exact products you want and get one email when a verified price hits your target.</p>
        <Link href="/tracker" className="btn">Open the price tracker</Link>
      </div>
      {cats.length > 0 && (
        <div className="card">
          <h3>Categories</h3>
          <ul className="side-list">{cats.map((c) => (
            <li key={c.category}><Link href={`/c/${c.category}`}>{categoryLabel(c.category)}</Link> <span className="muted tiny">{c.n}</span></li>
          ))}</ul>
        </div>
      )}
      {topStores.length > 0 && (
        <div className="card">
          <h3>Top stores</h3>
          <ul className="side-list">{topStores.map((s) => (
            <li key={s.slug}><Link href={`/stores/${s.slug}`}>{s.name}</Link> <span className="muted tiny">{s.deals} deals{s.coupons ? ` · ${s.coupons} codes` : ''}</span></li>
          ))}</ul>
          <Link href="/stores" className="small">All stores →</Link>
        </div>
      )}
      {coupons.length > 0 && (
        <div className="card">
          <h3>Latest coupon codes</h3>
          <ul className="side-list">{coupons.map((c) => (
            <li key={c.id}><Link href={`/stores/${c.retailer_slug}#coupons`}><b>{c.retailer_name}</b>: {c.title}</Link></li>
          ))}</ul>
          <Link href="/coupons" className="small">All coupons →</Link>
        </div>
      )}
    </aside>
  );
}
