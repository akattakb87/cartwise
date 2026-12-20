import { listDeals } from '@/lib/feed';
import DealFeed from '@/components/DealFeed';

export const dynamic = 'force-dynamic';

export default async function Free() {
  const deals = await listDeals({ tab: 'free', limit: 60 });
  return (
    <DealFeed title="Free stuff" deals={deals}
      intro="Freebies, free samples and $0 offers. Some need an account, a store visit or a purchase elsewhere; each post says what's required."
      tabs={[{ key: 'hot', label: '🔥 Hot', href: '/deals' }, { key: 'new', label: 'Newest', href: '/deals?tab=new' }, { key: 'free', label: 'Free stuff', href: '/free' }]}
      active="free" empty="No freebies right now. Check back soon." />
  );
}
