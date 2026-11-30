import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryFromPath, mapCondition, mapOffer } from '../lib/sources/bestbuy.ts';

const base = { sku: 6505727, name: 'Sony WH-1000XM5', salePrice: 299.99, regularPrice: 399.99, onSale: true,
  freeShipping: true, shippingCost: '', onlineAvailability: true, condition: 'New', url: 'https://www.bestbuy.com/site/x' };

test('maps a free-shipping, in-stock sale item', () => {
  assert.deepEqual(mapOffer(base), { sku: '6505727', priceCents: 29999, shippingCents: 0, regularPriceCents: 39999,
    inStock: true, condition: 'new', url: 'https://www.bestbuy.com/site/x' });
});

test('shipping: numeric cost kept; blank or missing cost is unknown, not free', () => {
  assert.equal(mapOffer({ ...base, freeShipping: false, shippingCost: 5.99 })!.shippingCents, 599);
  assert.equal(mapOffer({ ...base, freeShipping: false, shippingCost: '' })!.shippingCents, null);
  assert.equal(mapOffer({ ...base, freeShipping: false, shippingCost: null })!.shippingCents, null);
  assert.equal(mapOffer({ ...base, freeShipping: false, shippingCost: '7.50' })!.shippingCents, 750);
});

test('no fake discount; availability and condition mapped', () => {
  assert.equal(mapOffer({ ...base, regularPrice: 299.99 })!.regularPriceCents, null);
  assert.equal(mapOffer({ ...base, onlineAvailability: false })!.inStock, false);
  assert.equal(mapOffer({ ...base, onlineAvailability: undefined })!.inStock, false);
  assert.equal(mapCondition('Refurbished'), 'renewed');
  assert.equal(mapCondition('Pre-Owned'), 'used');
});

test('unusable products are skipped', () => {
  assert.equal(mapOffer({ ...base, salePrice: null }), null);
  assert.equal(mapOffer({ ...base, url: null }), null);
});

test('category from Best Buy path', () => {
  assert.equal(categoryFromPath([{ name: 'Best Buy' }, { name: 'Audio' }, { name: 'Headphones' }]), 'headphones');
  assert.equal(categoryFromPath(undefined), 'other');
});
