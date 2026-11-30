import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKrogerId, normalizeGtin, toKrogerIds, toUpc12 } from '../lib/gtin.ts';

test('normalizes valid UPC/EAN/GTIN to 14 digits', () => {
  assert.equal(normalizeGtin('027242923232'), '00027242923232'); // UPC-A
  assert.equal(normalizeGtin('0-27242-92323-2'), '00027242923232');
  assert.equal(normalizeGtin('4006381333931'), '04006381333931'); // EAN-13
  assert.equal(normalizeGtin('96385074'), '00000096385074');      // GTIN-8
});

test('rejects bad check digits and junk', () => {
  assert.equal(normalizeGtin('027242923233'), null);
  assert.equal(normalizeGtin('abc'), null);
  assert.equal(normalizeGtin('12345'), null);
  assert.equal(normalizeGtin(''), null);
  assert.equal(normalizeGtin(null), null);
});

test('conversions', () => {
  assert.equal(toUpc12('00027242923232'), '027242923232');
  assert.equal(toUpc12('04006381333931'), null);
  assert.deepEqual(toKrogerIds('00027242923232'), ['0002724292323', '0027242923232']);
  assert.equal(fromKrogerId('0002724292323'), '00027242923232'); // Kroger ID (no check digit) -> GTIN-14
  assert.equal(normalizeGtin(fromKrogerId('0001111041700')), fromKrogerId('0001111041700'));
});
