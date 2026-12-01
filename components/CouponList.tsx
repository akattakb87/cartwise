import Link from 'next/link';
import { timeAgo } from '@/lib/format';
import type { CouponRow } from '@/lib/feed';
import CouponCode from './CouponCode';

export default function CouponList({ coupons, showStore = true }: { coupons: CouponRow[]; showStore?: boolean }) {
  return (
    <div className="stack">
      {coupons.map((c) => (
        <div key={c.id} className="card coupon-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row tiny" style={{ gap: 6 }}>
              {showStore && <Link href={`/stores/${c.retailer_slug}`} className="store-tag">{c.retailer_name}</Link>}
              {c.code ? <span className="badge">Code</span> : <span className="badge">Sale</span>}
              {c.verified_at && <span className="badge green">Verified {timeAgo(c.verified_at)}</span>}
              {c.expires_at && <span className="badge amber">Ends {new Date(c.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
              {c.is_example && <span className="badge amber">Example</span>}
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>{c.title}</h3>
            {c.description && <div className="small muted">{c.description}</div>}
          </div>
          <div><CouponCode id={c.id} code={c.code} /></div>
        </div>
      ))}
    </div>
  );
}
