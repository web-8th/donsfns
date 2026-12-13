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
