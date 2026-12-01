import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { listCoupons, listDeals } from '@/lib/feed';
import DealFeed from '@/components/DealFeed';
import CouponList from '@/components/CouponList';

export const dynamic = 'force-dynamic';

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await one(`SELECT * FROM retailers WHERE slug = $1`, [slug]);
  if (!store) notFound();
  const [deals, coupons] = await Promise.all([listDeals({ retailerSlug: slug, tab: 'new', limit: 60 }), listCoupons({ retailerSlug: slug })]);
  return (
    <DealFeed
      title={`${store.name} deals & coupon codes`}
      intro={<>{deals.length} live deal{deals.length === 1 ? '' : 's'} and {coupons.length} coupon{coupons.length === 1 ? '' : 's'}.
        {store.is_example && <span className="badge amber" style={{ marginLeft: 6 }}>Example store</span>}</>}
      before={coupons.length > 0 ? <section id="coupons" style={{ marginBottom: 18 }}><h2>Coupon codes</h2><CouponList coupons={coupons} showStore={false} /></section> : undefined}
      deals={deals}
      empty={`No ${store.name} deals right now.`}
    />
  );
}
