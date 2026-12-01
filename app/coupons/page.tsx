import { listCoupons } from '@/lib/feed';
import CouponList from '@/components/CouponList';
import FeedSidebar from '@/components/FeedSidebar';

export const dynamic = 'force-dynamic';

export default async function Coupons() {
  const coupons = await listCoupons({ limit: 100 });
  return (
    <div className="feed-layout">
      <div className="feed-main">
        <h1>Coupon codes</h1>
        <p className="lead small">Promo codes and sales by store. &ldquo;Verified&rdquo; means an editor confirmed the code worked on that date. Codes can stop working without notice.</p>
        {coupons.length === 0 ? <div className="card muted">No coupon codes posted yet.</div> : <CouponList coupons={coupons} />}
      </div>
      <FeedSidebar />
    </div>
  );
}
