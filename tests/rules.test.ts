import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWatch, judge, parseDollars, type ObservationInput } from '../lib/rules.ts';

const now = new Date('2026-11-28T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
const obs = (over: Partial<ObservationInput> = {}): ObservationInput => ({
  id: 'o1', retailerId: 'r1', priceCents: 37900, shippingCents: 0, condition: 'new', sellerApproved: true,
  inStock: true, exactMatch: true, requiresCoupon: false, observedAt: hoursAgo(1), ...over,
});
const watch = { targetCents: 40000, condition: 'new', lastAlertTotalCents: null as number | null };

test('alerts when every trust check passes and total <= target', () => {
  assert.equal(judge(watch, obs(), now), 'eligible');
  assert.equal(judge(watch, obs({ priceCents: 40000 }), now), 'eligible'); // exactly at target
});

test('shipping counts toward the target', () => {
  assert.equal(judge(watch, obs({ priceCents: 39000, shippingCents: 1500 }), now), 'above_target');
});

test('suppresses doubtful offers', () => {
  assert.equal(judge(watch, obs({ observedAt: hoursAgo(30) }), now), 'stale');
  assert.equal(judge(watch, obs({ observedAt: new Date(now.getTime() + 3600_000) }), now), 'stale');
  assert.equal(judge(watch, obs({ inStock: false }), now), 'out_of_stock');
  assert.equal(judge(watch, obs({ exactMatch: false }), now), 'model_ambiguity');
  assert.equal(judge(watch, obs({ shippingCents: null }), now), 'unknown_shipping');
  assert.equal(judge(watch, obs({ condition: 'renewed' }), now), 'condition_mismatch');
  assert.equal(judge(watch, obs({ sellerApproved: false }), now), 'seller_not_approved');
  assert.equal(judge(watch, obs({ requiresCoupon: true }), now), 'coupon_condition');
});

test('no duplicate alert unless the total drops further', () => {
  const alerted = { ...watch, lastAlertTotalCents: 37900 };
  assert.equal(judge(alerted, obs(), now), 'already_alerted');
  assert.equal(judge(alerted, obs({ priceCents: 38500 }), now), 'already_alerted');
  assert.equal(judge(alerted, obs({ priceCents: 36900 }), now), 'eligible');
});

test('uses only the newest check per retailer and picks the lowest eligible total', () => {
  const r = evaluateWatch(watch, [
    obs({ id: 'old', priceCents: 30000, observedAt: hoursAgo(5) }),
    obs({ id: 'new', priceCents: 42900, observedAt: hoursAgo(1) }), // r1 now above target
    obs({ id: 'r2', retailerId: 'r2', priceCents: 38900, shippingCents: 500 }),
  ], now);
  assert.deepEqual(r.decisions.map((d) => [d.observation.id, d.decision]).sort(), [['new', 'above_target'], ['r2', 'eligible']]);
  assert.equal(r.alert?.observation.id, 'r2');
  assert.equal(r.alert?.totalCents, 39400);
});

test('no alert when nothing qualifies', () => {
  assert.equal(evaluateWatch(watch, [obs({ shippingCents: null })], now).alert, null);
  assert.equal(evaluateWatch(watch, [], now).alert, null);
});

test('parses dollar input', () => {
  assert.equal(parseDollars('$1,234.50'), 123450);
  assert.equal(parseDollars('400'), 40000);
  assert.equal(parseDollars('399.9'), 39990);
  assert.equal(parseDollars('abc'), null);
  assert.equal(parseDollars('-5'), null);
  assert.equal(parseDollars('1.234'), null);
});

import { bestDeal, trustCheck } from '../lib/rules.ts';

test('trustCheck matches the alert rules', () => {
  assert.equal(trustCheck(obs(), 'new', now), null);
  assert.equal(trustCheck(obs({ shippingCents: null }), 'new', now), 'unknown_shipping');
  assert.equal(trustCheck(obs({ observedAt: hoursAgo(30) }), 'new', now), 'stale');
});

test('bestDeal picks the lowest trusted total and ignores doubtful offers', () => {
  const d = bestDeal([
    obs({ id: 'a', retailerId: 'r1', priceCents: 30000, shippingCents: null }),        // cheapest but unknown shipping
    obs({ id: 'b', retailerId: 'r2', priceCents: 34900, shippingCents: 1000 }),        // 35900
    obs({ id: 'c', retailerId: 'r3', priceCents: 35500, shippingCents: 0, regularPriceCents: 49900 }), // 35500 best
    obs({ id: 'd', retailerId: 'r4', priceCents: 20000, inStock: false }),
  ], now)!;
  assert.equal(d.observation.id, 'c');
  assert.equal(d.totalCents, 35500);
  assert.equal(d.pctOffRegular, 29);
  assert.deepEqual(d.others.map((o) => o.observation.id), ['b']);
});

test('bestDeal: no fake discount when regular price is missing or not higher', () => {
  assert.equal(bestDeal([obs()], now)!.pctOffRegular, null);
  assert.equal(bestDeal([obs({ regularPriceCents: 37900 })], now)!.pctOffRegular, null);
  assert.equal(bestDeal([obs({ shippingCents: null })], now), null);
});
