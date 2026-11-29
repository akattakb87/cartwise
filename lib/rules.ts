// The alert rules. Pure functions, no I/O, so they can be unit-tested.
// Principle from the PRD: when in doubt, don't alert.

export type ObservationInput = {
  id: string;
  retailerId: string;
  priceCents: number;
  shippingCents: number | null; // null = unknown
  condition: string;
  sellerApproved: boolean;
  inStock: boolean;
  exactMatch: boolean;
  requiresCoupon: boolean;
  observedAt: Date;
};

export type WatchInput = {
  targetCents: number;
  condition: string;
  lastAlertTotalCents: number | null;
};

export type Decision =
  | 'eligible'
  | 'stale'
  | 'out_of_stock'
  | 'model_ambiguity'
  | 'unknown_shipping'
  | 'condition_mismatch'
  | 'seller_not_approved'
  | 'coupon_condition'
  | 'above_target'
  | 'already_alerted';

export const DECISION_LABELS: Record<Decision, string> = {
  eligible: 'Meets your target',
  stale: 'Price check is too old to trust',
  out_of_stock: 'Out of stock',
  model_ambiguity: 'Listing not confirmed as your exact model',
  unknown_shipping: 'Shipping cost unknown',
  condition_mismatch: 'Different condition (not new)',
  seller_not_approved: 'Seller not approved',
  coupon_condition: 'Price depends on a coupon',
  above_target: 'Above your target',
  already_alerted: 'Already alerted at this price or lower',
};

export const DEFAULT_STALE_HOURS = 26;

export function totalCents(o: Pick<ObservationInput, 'priceCents' | 'shippingCents'>): number | null {
  return o.shippingCents === null ? null : o.priceCents + o.shippingCents;
}

/** Decide what a single observation means for a watch. Order matters: trust checks first. */
export function judge(
  watch: WatchInput,
  o: ObservationInput,
  now: Date,
  staleHours = DEFAULT_STALE_HOURS,
): Decision {
  if (now.getTime() - o.observedAt.getTime() > staleHours * 3_600_000) return 'stale';
  if (o.observedAt.getTime() > now.getTime() + 5 * 60_000) return 'stale'; // future-dated: don't trust
  if (!o.inStock) return 'out_of_stock';
  if (!o.exactMatch) return 'model_ambiguity';
  if (o.shippingCents === null) return 'unknown_shipping';
  if (o.condition !== watch.condition) return 'condition_mismatch';
  if (!o.sellerApproved) return 'seller_not_approved';
  if (o.requiresCoupon) return 'coupon_condition';
  const total = o.priceCents + o.shippingCents;
  if (total > watch.targetCents) return 'above_target';
  if (watch.lastAlertTotalCents !== null && total >= watch.lastAlertTotalCents) return 'already_alerted';
  return 'eligible';
}

/** Keep only the newest observation per retailer. */
export function latestPerRetailer<T extends ObservationInput>(obs: T[]): T[] {
  const best = new Map<string, T>();
  for (const o of obs) {
    const cur = best.get(o.retailerId);
    if (!cur || o.observedAt > cur.observedAt) best.set(o.retailerId, o);
  }
  return [...best.values()];
}

export type Evaluation<T extends ObservationInput> = {
  decisions: { observation: T; decision: Decision }[];
  alert: { observation: T; totalCents: number } | null;
};

/** Evaluate a watch against all observations of its product. Alerts on the lowest eligible total. */
export function evaluateWatch<T extends ObservationInput>(
  watch: WatchInput,
  observations: T[],
  now: Date,
  staleHours = DEFAULT_STALE_HOURS,
): Evaluation<T> {
  const decisions = latestPerRetailer(observations).map((observation) => ({
    observation,
    decision: judge(watch, observation, now, staleHours),
  }));
  let alert: Evaluation<T>['alert'] = null;
  for (const d of decisions) {
    if (d.decision !== 'eligible') continue;
    const t = totalCents(d.observation)!;
    if (!alert || t < alert.totalCents) alert = { observation: d.observation, totalCents: t };
  }
  return { decisions, alert };
}

/** Parse "$1,234.50" / "379" into cents. Returns null if invalid. */
export function parseDollars(input: string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

export function formatCents(c: number): string {
  return (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
