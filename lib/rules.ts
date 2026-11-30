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
  /** Strike-through "regular" price shown on the retailer listing, if any. The retailer's claim, not ours. */
  regularPriceCents?: number | null;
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

/**
 * Is this offer trustworthy enough to show as a deal or alert on? Returns the reason it isn't, or null.
 * Shared by the alert rules and the "best deal" finder so both apply the same standard.
 */
export function trustCheck(
  o: ObservationInput,
  condition: string,
  now: Date,
  staleHours = DEFAULT_STALE_HOURS,
): Exclude<Decision, 'eligible' | 'above_target' | 'already_alerted'> | null {
  if (now.getTime() - o.observedAt.getTime() > staleHours * 3_600_000) return 'stale';
  if (o.observedAt.getTime() > now.getTime() + 5 * 60_000) return 'stale'; // future-dated: don't trust
  if (!o.inStock) return 'out_of_stock';
  if (!o.exactMatch) return 'model_ambiguity';
  if (o.shippingCents === null) return 'unknown_shipping';
  if (o.condition !== condition) return 'condition_mismatch';
  if (!o.sellerApproved) return 'seller_not_approved';
  if (o.requiresCoupon) return 'coupon_condition';
  return null;
}

export type Deal<T extends ObservationInput> = {
  observation: T;
  totalCents: number;
  /** Percent below the retailer's own listed regular price (item price only), when the listing shows one. */
  pctOffRegular: number | null;
  /** Other trusted offers, cheapest first, for comparison. */
  others: { observation: T; totalCents: number }[];
};

/**
 * The best deal right now: lowest price + shipping among trusted, current offers (newest check per retailer).
 * Ties go to the more recently checked offer. Returns null when no offer passes the trust checks.
 */
export function bestDeal<T extends ObservationInput>(
  observations: T[],
  now: Date,
  staleHours = DEFAULT_STALE_HOURS,
  condition = 'new',
): Deal<T> | null {
  const trusted = latestPerRetailer(observations)
    .filter((o) => trustCheck(o, condition, now, staleHours) === null)
    .map((o) => ({ observation: o, totalCents: o.priceCents + o.shippingCents! }))
    .sort((a, b) => a.totalCents - b.totalCents || b.observation.observedAt.getTime() - a.observation.observedAt.getTime());
  if (!trusted.length) return null;
  const [best, ...others] = trusted;
  const reg = best.observation.regularPriceCents;
  const pct = reg && reg > best.observation.priceCents ? Math.round((1 - best.observation.priceCents / reg) * 100) : null;
  return { ...best, pctOffRegular: pct && pct >= 1 ? pct : null, others };
}

/** Decide what a single observation means for a watch. Order matters: trust checks first. */
export function judge(
  watch: WatchInput,
  o: ObservationInput,
  now: Date,
  staleHours = DEFAULT_STALE_HOURS,
): Decision {
  const distrust = trustCheck(o, watch.condition, now, staleHours);
  if (distrust) return distrust;
  const total = o.priceCents + o.shippingCents!;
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
