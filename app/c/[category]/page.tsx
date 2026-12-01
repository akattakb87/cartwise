import { notFound } from 'next/navigation';
import { listDeals } from '@/lib/feed';
import { categoryLabel } from '@/lib/deals';
import DealFeed from '@/components/DealFeed';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ category: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { category } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(category)) notFound();
  const tab = (await searchParams).tab === 'new' ? 'new' : 'hot';
  const deals = await listDeals({ category, tab, limit: 60 });
  const label = categoryLabel(category);
  return (
    <DealFeed title={`${label} deals`} deals={deals}
      tabs={[{ key: 'hot', label: '🔥 Hot', href: `/c/${category}` }, { key: 'new', label: 'Newest', href: `/c/${category}?tab=new` }]}
      active={tab} empty={`No ${label.toLowerCase()} deals right now.`} />
  );
}
