import Link from 'next/link';
import { categories, categoryLabel, getDeals, hasRealProducts, type SortKey } from '@/lib/deals';
import { readList } from '@/lib/list';
import { CHECK_CADENCE, SALE_EVENT, SALE_EVENT_NOTE } from '@/lib/config';
import DealCard from '@/components/DealCard';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string; sort?: string }> }) {
  const sp = await searchParams;
  const cat = sp.cat && /^[a-z0-9-]{1,60}$/.test(sp.cat) ? sp.cat : undefined;
  const search = sp.q?.trim().slice(0, 80) || undefined;
  const sort: SortKey = sp.sort === 'price' || sp.sort === 'name' ? sp.sort : 'best';
  // Example products only fill an empty catalog. Once one real product exists, examples leave the home page.
  const excludeExamples = await hasRealProducts();
  const [items, cats, list] = await Promise.all([
    getDeals({ category: cat, search, sort, excludeExamples }), categories({ excludeExamples }), readList()]);
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ cat, q: search, sort: sort === 'best' ? undefined : sort, ...o })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/?${s}` : '/';
  };
  const withDeal = items.filter((i) => i.deal).length;

  return (
    <>
      <div className="hero">
        {SALE_EVENT ? (
          <div className="event-banner"><b>{SALE_EVENT} is on.</b> {SALE_EVENT_NOTE || 'Prices move fast. Add what you need and we\u2019ll show the best verified deal on each.'}</div>
        ) : (
          <div className="badge green" style={{ marginBottom: 10 }}>Price tracker</div>
        )}
        <h1>Pick the exact product you want. Get one email when its total hits your price.</h1>
        <p className="lead">
          Add products to your list and see the lowest price <b>plus shipping</b> across the retailers we check, counting
          only offers confirmed as the exact model, in stock and recently checked. Not cheap enough yet? One email watches your whole list, any time of year.
        </p>
      </div>

      <form className="filters" action="/" method="get">
        <input type="text" name="q" defaultValue={search} placeholder="Search brand or model" aria-label="Search" />
        {cat && <input type="hidden" name="cat" value={cat} />}
        <select name="sort" defaultValue={sort} aria-label="Sort">
          <option value="best">Biggest % off first</option>
          <option value="price">Lowest price first</option>
          <option value="name">Name A–Z</option>
        </select>
        <button type="submit" className="secondary">Apply</button>
      </form>
      <div className="chips">
        <Link href={qs({ cat: undefined })} className={`chip ${!cat ? 'on' : ''}`}>All</Link>
        {cats.map((c) => (
          <Link key={c.category} href={qs({ cat: c.category })} className={`chip ${cat === c.category ? 'on' : ''}`}>
            {categoryLabel(c.category)} <span className="muted">{c.n}</span>
          </Link>
        ))}
      </div>

      <div className="spread" style={{ margin: '8px 0 14px' }}>
        <div className="muted small">{items.length} product{items.length === 1 ? '' : 's'} · {withDeal} with a verified deal now</div>
        {list.length > 0 && <Link href="/list" className="btn">View my list ({list.length}) →</Link>}
      </div>

      {items.length === 0 && (
        <div className="notice info">
          {search || cat ? 'No products match. Try another search or category.' : <>No products yet. An admin can add them at <Link href="/admin">/admin</Link>.</>}
        </div>
      )}
      <div className="grid">
        {items.map((it) => <DealCard key={it.product.id} item={it} inList={list.includes(it.product.slug)} returnTo={qs({})} />)}
      </div>
      <p className="muted tiny" style={{ marginTop: 22 }}>
        {CHECK_CADENCE} &ldquo;% off&rdquo; compares to the regular price the retailer shows on its own listing; CartWise doesn&rsquo;t
        invent reference prices. &ldquo;Best&rdquo; means best among the retailers we check, not every store online.
      </p>
    </>
  );
}
