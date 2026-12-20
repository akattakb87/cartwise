import { listDeals, type FeedTab } from '@/lib/feed';
import { SALE_EVENT, SALE_EVENT_NOTE } from '@/lib/config';
import DealFeed from '@/components/DealFeed';

export const dynamic = 'force-dynamic';
const PER_PAGE = 30;

// Out of pilot scope: the deals feed is no longer linked from the nav. The tracker is the product.
export default async function Deals({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const tab: FeedTab = sp.tab === 'new' ? 'new' : 'hot';
  const search = sp.q?.trim().slice(0, 80) || undefined;
  const page = Math.max(1, Math.min(50, Number(sp.page) || 1));
  const deals = await listDeals({ tab, search, limit: PER_PAGE + 1, offset: (page - 1) * PER_PAGE });
  const href = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab === 'hot' ? undefined : tab, q: search, ...o })) if (v !== undefined && v !== '' && !(k === 'page' && Number(v) === 1)) p.set(k, String(v));
    const s = p.toString(); return s ? `/deals?${s}` : '/deals';
  };
  return (
    <DealFeed
      title={search ? `Deals matching “${search}”` : 'Today’s best deals'}
      intro={<>Hand-picked deals and price-verified drops from the stores we track, plus coupon codes and freebies. Prices can change after posting; confirm at checkout.</>}
      before={<>
        {SALE_EVENT && <div className="event-banner"><b>{SALE_EVENT} is on.</b> {SALE_EVENT_NOTE || 'New deals are posted throughout the day.'}</div>}
        <form action="/deals" method="get" className="filters">
          <input type="text" name="q" defaultValue={search} placeholder="Search deals, stores or categories" aria-label="Search deals" />
          {tab !== 'hot' && <input type="hidden" name="tab" value={tab} />}
          <button type="submit" className="secondary">Search</button>
        </form>
      </>}
      tabs={[{ key: 'hot', label: '🔥 Hot', href: href({ tab: undefined, page: undefined }) }, { key: 'new', label: 'Newest', href: href({ tab: 'new', page: undefined }) },
        { key: 'free', label: 'Free stuff', href: '/free' }]}
      active={tab}
      deals={deals.slice(0, PER_PAGE)}
      pageLinks={{ prev: page > 1 ? href({ page: page - 1 }) : undefined, next: deals.length > PER_PAGE ? href({ page: page + 1 }) : undefined }}
      empty={search ? 'No deals match that search.' : 'No deals posted yet. Editors can post deals in Admin → Deals, and verified price drops appear here automatically.'}
    />
  );
}
