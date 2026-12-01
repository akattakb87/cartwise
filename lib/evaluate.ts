import { q } from './db';
import { STALE_HOURS } from './config';
import { evaluateWatch, type ObservationInput } from './rules';
import { alertEmail, links, sendEmail } from './email';

type ObsRow = {
  id: string; product_id: string; retailer_id: string; retailer_name: string; price_cents: number;
  shipping_cents: number | null; condition: string; seller: string; seller_approved: boolean; in_stock: boolean;
  exact_match: boolean; requires_coupon: boolean; offer_url: string; observed_at: Date; is_example: boolean;
  regular_price_cents: number | null;
};
type WatchRow = {
  id: string; product_id: string; target_cents: number; condition: string; last_alert_total_cents: number | null;
  email: string; unsubscribe_token: string; brand: string; model: string; configuration: string;
};

export type Obs = ObservationInput & { row: ObsRow };

export function toObs(r: ObsRow): Obs {
  return {
    id: r.id, retailerId: r.retailer_id, priceCents: r.price_cents, shippingCents: r.shipping_cents,
    condition: r.condition, sellerApproved: r.seller_approved, inStock: r.in_stock, exactMatch: r.exact_match,
    requiresCoupon: r.requires_coupon, observedAt: new Date(r.observed_at), regularPriceCents: r.regular_price_cents, row: r,
  };
}

/** Latest observation per (product, retailer). */
export async function latestObservations(productIds?: string[]): Promise<ObsRow[]> {
  return q<ObsRow>(
    `SELECT DISTINCT ON (o.product_id, o.retailer_id) o.*, r.name AS retailer_name
     FROM observations o JOIN retailers r ON r.id = o.retailer_id
     ${productIds ? 'WHERE o.product_id = ANY($1)' : ''}
     ORDER BY o.product_id, o.retailer_id, o.observed_at DESC, o.created_at DESC`,
    productIds ? [productIds] : []);
}

export type RunSummary = { watchesChecked: number; alertsSent: number; alertsFailed: number };

/**
 * Evaluate active, verified, subscribed watches and send at most one alert per watch per run.
 * Re-alerts only when the total drops below the last alerted total.
 */
export async function runEvaluation(opts: { productId?: string; watchId?: string } = {}): Promise<RunSummary> {
  const params: unknown[] = [];
  let where = `w.status = 'active' AND w.deleted_at IS NULL AND u.verified_at IS NOT NULL AND u.unsubscribed_at IS NULL AND p.active`;
  if (opts.productId) { params.push(opts.productId); where += ` AND w.product_id = $${params.length}`; }
  if (opts.watchId) { params.push(opts.watchId); where += ` AND w.id = $${params.length}`; }

  const watches = await q<WatchRow>(
    `SELECT w.id, w.product_id, w.target_cents, w.condition, w.last_alert_total_cents,
            u.email, u.unsubscribe_token, p.brand, p.model, p.configuration
     FROM watches w JOIN users u ON u.id = w.user_id JOIN products p ON p.id = w.product_id
     WHERE ${where}`, params);
  const summary: RunSummary = { watchesChecked: watches.length, alertsSent: 0, alertsFailed: 0 };
  // Keep auto-posted deals in step with the newest verified prices.
  if (!opts.watchId) {
    const { refreshAutoDeals } = await import('./autodeals');
    await refreshAutoDeals(opts.productId ? [opts.productId] : undefined);
  }
  if (!watches.length) return summary;

  const obsRows = await latestObservations([...new Set(watches.map((w) => w.product_id))]);
  const byProduct = new Map<string, Obs[]>();
  for (const r of obsRows) {
    const list = byProduct.get(r.product_id) ?? [];
    list.push(toObs(r));
    byProduct.set(r.product_id, list);
  }
  const now = new Date();

  for (const w of watches) {
    const result = evaluateWatch(
      { targetCents: w.target_cents, condition: w.condition, lastAlertTotalCents: w.last_alert_total_cents },
      byProduct.get(w.product_id) ?? [], now, STALE_HOURS);

    for (const d of result.decisions) {
      await q(`INSERT INTO evaluations (watch_id, observation_id, decision) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
        [w.id, d.observation.id, d.decision]);
    }
    if (!result.alert) continue;

    const { observation: o, totalCents } = result.alert;
    // Atomic duplicate guard: only one concurrent run can claim this drop.
    const claimed = await q(
      `UPDATE watches SET last_alert_total_cents = $2, last_alerted_at = now()
       WHERE id = $1 AND (last_alert_total_cents IS NULL OR last_alert_total_cents > $2) RETURNING id`,
      [w.id, totalCents]);
    if (!claimed.length) continue;

    const [alert] = await q<{ id: string }>(
      `INSERT INTO alerts (watch_id, observation_id, total_cents, is_example, target_cents) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [w.id, o.id, totalCents, o.row.is_example, w.target_cents]);
    const mail = alertEmail({
      productLabel: `${w.brand} ${w.model} (${w.configuration})`,
      retailerName: o.row.retailer_name, seller: o.row.seller,
      priceCents: o.priceCents, shippingCents: o.shippingCents!, totalCents, targetCents: w.target_cents,
      condition: o.condition, observedAt: o.observedAt,
      clickUrl: links.click(alert.id), manageUrl: links.manage(), unsubscribeUrl: links.unsubscribe(w.unsubscribe_token),
      isExample: o.row.is_example,
    });
    const status = await sendEmail({ to: w.email, kind: 'alert', ...mail, unsubscribeUrl: links.unsubscribe(w.unsubscribe_token) });
    await q('UPDATE alerts SET email_status = $2 WHERE id = $1', [alert.id, status]);
    if (status === 'failed') {
      // Release the claim so the next run can retry.
      await q('UPDATE watches SET last_alert_total_cents = $2 WHERE id = $1 AND last_alert_total_cents = $3',
        [w.id, w.last_alert_total_cents, totalCents]);
      summary.alertsFailed++;
    } else summary.alertsSent++;
  }
  return summary;
}
