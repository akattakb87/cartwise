import { DECISION_LABELS, formatCents, judge, totalCents, type Decision } from '@/lib/rules';
import { STALE_HOURS } from '@/lib/config';
import { absTime, timeAgo } from '@/lib/format';
import { toObs } from '@/lib/evaluate';

type ObsRow = Parameters<typeof toObs>[0];

export default function OfferTable({ offers, watch, bestId }: {
  offers: ObsRow[];
  bestId?: string;
  watch?: { targetCents: number; condition: string; lastAlertTotalCents: number | null };
}) {
  if (!offers.length) return <p className="muted small">No checked offers yet. Your watch still works: we&rsquo;ll evaluate the first offer we check.</p>;
  const now = new Date();
  return (
    <table>
      <thead>
        <tr><th>Retailer</th><th>Price</th><th>Shipping</th><th>Total</th><th>Checked</th>{watch && <th>Status</th>}</tr>
      </thead>
      <tbody>
        {offers.map((r) => {
          const o = toObs(r);
          const t = totalCents(o);
          let d: Decision | null = watch ? judge({ ...watch, lastAlertTotalCents: null }, o, now, STALE_HOURS) : null;
          return (
            <tr key={r.id} style={r.id === bestId ? { background: '#eef8f3' } : undefined}>
              <td>
                {r.retailer_name}{r.id === bestId && <> <span className="badge green">Best</span></>}
                {r.seller && <div className="muted tiny">Sold by {r.seller}</div>}
                {r.is_example && <div><span className="badge amber">Example data</span></div>}
              </td>
              <td>{formatCents(r.price_cents)}
                {r.regular_price_cents && r.regular_price_cents > r.price_cents ? <div className="tiny muted">was <s>{formatCents(r.regular_price_cents)}</s> (listed)</div> : null}
                {!r.in_stock && <div className="tiny" style={{ color: 'var(--red)' }}>Out of stock</div>}</td>
              <td>{r.shipping_cents === null ? <span className="muted">Unknown</span> : r.shipping_cents === 0 ? 'Free' : formatCents(r.shipping_cents)}</td>
              <td><b>{t === null ? '—' : formatCents(t)}</b></td>
              <td title={absTime(r.observed_at)}>{timeAgo(r.observed_at)}<div className="muted tiny">{absTime(r.observed_at)}</div></td>
              {watch && d && (
                <td><span className={`badge ${d === 'eligible' ? 'green' : d === 'above_target' ? '' : 'amber'}`}>{DECISION_LABELS[d]}</span></td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
