// Self-check: node --experimental-strip-types lib/invoicing/shared.test.ts
import assert from 'node:assert/strict';

import { computeTotals, money } from './shared.ts';

assert.deepEqual(computeTotals([{ amount: 1000 }, { amount: 333.33 }], 0.05), {
  subtotal: 1333.33,
  tax_amount: 66.67,
  total: 1400,
});
assert.deepEqual(computeTotals([{ amount: 0.1 }, { amount: 0.2 }], 0), {
  subtotal: 0.3,
  tax_amount: 0,
  total: 0.3,
});
assert.equal(money(5), '$5.00');
console.log('shared.ts ok');

import { costPrice, fmtLength, normalizeGstNumber } from './shared.ts';

assert.equal(fmtLength(1446), '120 ft 6 in');
assert.equal(fmtLength(120), '10 ft');
assert.equal(normalizeGstNumber('123456789rt0001'), '123456789 RT0001');
assert.equal(normalizeGstNumber('12345678 RT0001'), null);
assert.equal(costPrice({ cost: 100, multiplier: 2, markup_pct: 30 }), 260);
console.log('shared.ts quote helpers ok');
