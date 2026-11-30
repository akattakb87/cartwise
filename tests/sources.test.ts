import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapEbayItem, pickEbayOffer, type EbayItem } from '../lib/sources/ebay.ts';
import { mapKrogerProduct } from '../lib/sources/kroger.ts';
import { StreamingCsv, mapFeedRow, parseShipping, resolveColumns } from '../lib/sources/feeds.ts';
import { moneyToCents } from '../lib/sources/common.ts';

const item = (o: Partial<EbayItem> = {}): EbayItem => ({
  itemId: 'v1|1', title: 'x', price: { value: '199.99', currency: 'USD' }, conditionId: '1000',
  shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '0.00' } }],
  itemWebUrl: 'https://www.ebay.com/itm/1', seller: { username: 'good', feedbackPercentage: '99.5', feedbackScore: 5000 }, ...o,
});

test('eBay: fixed shipping known, calculated/missing unknown', () => {
  assert.equal(mapEbayItem(item())!.shippingCents, 0);
  assert.equal(mapEbayItem(item({ shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '7.50' } }] }))!.shippingCents, 750);
  assert.equal(mapEbayItem(item({ shippingOptions: [{ shippingCostType: 'CALCULATED' }] }))!.shippingCents, null);
  assert.equal(mapEbayItem(item({ shippingOptions: [] }))!.shippingCents, null);
});

test('eBay: seller trust threshold and non-USD skipped', () => {
  assert.equal(mapEbayItem(item({ seller: { username: 'new', feedbackPercentage: '100', feedbackScore: 3 } }))!.sellerApproved, false);
  assert.equal(mapEbayItem(item({ seller: { username: 'meh', feedbackPercentage: '95.0', feedbackScore: 9000 } }))!.sellerApproved, false);
  assert.equal(mapEbayItem(item({ price: { value: '10', currency: 'GBP' } })), null);
});

test('eBay: picks cheapest trusted new offer with known shipping (price + shipping)', () => {
  const o = pickEbayOffer([
    item({ itemId: 'a', price: { value: '150', currency: 'USD' }, seller: { username: 'risky', feedbackPercentage: '90', feedbackScore: 10 } }),
    item({ itemId: 'b', price: { value: '170', currency: 'USD' }, shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '20' } }] }),
    item({ itemId: 'c', price: { value: '185', currency: 'USD' } }),
    item({ itemId: 'd', price: { value: '160', currency: 'USD' }, shippingOptions: [{ shippingCostType: 'CALCULATED' }] }),
    item({ itemId: 'e', price: { value: '100', currency: 'USD' }, conditionId: '3000' }),
  ])!;
  assert.equal(o.priceCents + (o.shippingCents ?? 0), 18500);
  assert.equal(pickEbayOffer([item({ shippingOptions: [] })])!.shippingCents, null);
  assert.equal(pickEbayOffer([]), null);
});

test('Kroger: promo vs regular, stock, pickup price', () => {
  const p = { productId: '0001111041700', productPageURI: '/p/milk/0001111041700',
    items: [{ price: { regular: 3.49, promo: 2.99 }, inventory: { stockLevel: 'HIGH' }, fulfillment: { instore: true, curbside: true } }] };
  const o = mapKrogerProduct(p)!;
  assert.deepEqual([o.priceCents, o.regularPriceCents, o.shippingCents, o.inStock, o.url],
    [299, 349, 0, true, 'https://www.kroger.com/p/milk/0001111041700']);
  const noPromo = mapKrogerProduct({ ...p, items: [{ ...p.items[0], price: { regular: 3.49, promo: 0 } }] })!;
  assert.deepEqual([noPromo.priceCents, noPromo.regularPriceCents], [349, null]);
  assert.equal(mapKrogerProduct({ ...p, items: [{ ...p.items[0], inventory: { stockLevel: 'TEMPORARILY_OUT_OF_STOCK' } }] })!.inStock, false);
  assert.equal(mapKrogerProduct({ ...p, items: [{ ...p.items[0], fulfillment: { delivery: true } }] })!.inStock, false);
  assert.equal(mapKrogerProduct({ ...p, items: [{ ...p.items[0], price: {} }] }), null);
});

test('money and shipping parsing', () => {
  assert.equal(moneyToCents('1,299.99 USD'), 129999);
  assert.equal(moneyToCents('$5'), 500);
  assert.equal(parseShipping('US:::5.99 USD'), 599);
  assert.equal(parseShipping('Free'), 0);
  assert.equal(parseShipping('0.00'), 0);
  assert.equal(parseShipping(''), null);
});

test('feeds: column resolution across formats + honest row mapping', () => {
  const awin = resolveColumns(['aw_deep_link', 'product_name', 'search_price', 'rrp_price', 'delivery_cost', 'product_GTIN', 'in_stock']);
  const r = mapFeedRow(['https://www.awin1.com/x', 'TV', '899.00', '1299.00', '0', '027242923232', '1'], awin, 'Shop')!;
  assert.equal(r.gtin, '00027242923232');
  assert.deepEqual([r.offer.priceCents, r.offer.regularPriceCents, r.offer.shippingCents, r.offer.inStock], [89900, 129900, 0, true]);

  const google = resolveColumns(['id', 'title', 'link', 'price', 'sale_price', 'gtin', 'availability', 'shipping']);
  const g = mapFeedRow(['1', 'TV', 'https://t.example/1', '1299.00 USD', '999.00 USD', '027242923232', 'in stock', ''], google, 'Shop')!;
  assert.deepEqual([g.offer.priceCents, g.offer.regularPriceCents, g.offer.shippingCents], [99900, 129900, null]);

  assert.equal(mapFeedRow(['1', 'TV', 'https://t.example/1', '1299 USD', '', 'bad', 'in stock', ''], google, 'S'), null);
  assert.equal(mapFeedRow(['1', 'TV', 'https://t.example/1', '1299 USD', '', '027242923232', 'maybe', ''], google, 'S')!.offer.inStock, false);
  const over = resolveColumns(['SKU_BARCODE', 'cost', 'href'], { gtin: 'SKU_BARCODE', price: 'cost', url: 'href' });
  assert.deepEqual([over.gtin, over.price, over.url], [0, 1, 2]);
});

test('streaming CSV: quotes, embedded newlines, chunk boundaries, tab detection', () => {
  const rows: string[][] = [];
  const p = new StreamingCsv((r) => { rows.push(r); });
  const text = 'a,b,c\n"x, ""y""","multi\nline",3\r\n4,5,6\n';
  for (let i = 0; i < text.length; i += 3) p.push(text.slice(i, i + 3));
  p.end();
  assert.deepEqual(rows, [['a', 'b', 'c'], ['x, "y"', 'multi\nline', '3'], ['4', '5', '6']]);
  const tabs: string[][] = []; const t = new StreamingCsv((r) => { tabs.push(r); }); t.push('a\tb\n1\t2\n'); t.end();
  assert.deepEqual(tabs, [['a', 'b'], ['1', '2']]);
});
