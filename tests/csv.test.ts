import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, validatePriceCsv, validateProductCsv } from '../lib/csv.ts';

test('parses quoted fields, commas and blank lines', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\n\n1,2\n'), [['a', 'b'], ['x, y', 'say "hi"'], ['1', '2']]);
});

test('price rows: blank shipping = unknown, free = 0, defaults are safe', () => {
  const { rows, errors } = validatePriceCsv(
    'product,retailer,price,shipping,regular_price,url\n' +
    'tv-a,best-buy,$1,299.99,free,1599.99,https://x.test/a\n'.replace('$1,299.99', '"$1,299.99"') +
    'tv-a,target,1310,,,https://x.test/b\n');
  assert.deepEqual(errors, []);
  assert.equal(rows[0].priceCents, 129999);
  assert.equal(rows[0].shippingCents, 0);
  assert.equal(rows[0].regularPriceCents, 159999);
  assert.equal(rows[1].shippingCents, null);
  assert.equal(rows[1].inStock, true);
  assert.equal(rows[1].requiresCoupon, false);
  assert.equal(rows[1].observedAt, null);
});

test('price rows: reports every problem with its line number', () => {
  const now = new Date('2026-11-28T12:00:00Z');
  const { errors } = validatePriceCsv(
    'product,retailer,price,shipping,in_stock,condition,url,checked_at\n' +
    ',r,abc,5,maybe,refurb,ftp://x,2026-12-01T00:00Z\n', now);
  assert.ok(errors.some((e) => e.startsWith('Line 2: product')));
  assert.ok(errors.some((e) => e.includes('price "abc"')));
  assert.ok(errors.some((e) => e.includes('yes/no')));
  assert.ok(errors.some((e) => e.includes('condition')));
  assert.ok(errors.some((e) => e.includes('url')));
  assert.ok(errors.some((e) => e.includes('future')));
});

test('missing required columns', () => {
  assert.deepEqual(validatePriceCsv('product,price\nx,1').errors, ['Missing column "retailer".', 'Missing column "url".']);
  assert.ok(validateProductCsv('brand,model\nA,B').errors[0].includes('configuration'));
});
