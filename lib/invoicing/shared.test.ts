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

import { costPrice, fmtLength, fmtMetres, normalizeGstNumber } from './shared.ts';

assert.equal(fmtLength(1446), '120 ft 6 in');
assert.equal(fmtLength(120), '10 ft');
assert.equal(fmtMetres(1250), '12.5 m');
assert.equal(fmtMetres(300), '3 m');
assert.equal(normalizeGstNumber('123456789rt0001'), '123456789 RT0001');
assert.equal(normalizeGstNumber('12345678 RT0001'), null);
assert.equal(costPrice({ cost: 100, multiplier: 2, markup_pct: 30 }), 260);
console.log('shared.ts quote helpers ok');

{
  const { owing, addDays, reminderDue, paymentRequestText } = await import('./shared.ts');
  assert.equal(owing(100, 40.01), 59.99);
  assert.equal(owing(100, 150), 0);
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  const now = new Date('2026-12-12T16:00:00Z');
  assert.equal(reminderDue(null, '2026-12-09T15:00:00Z', now), true);
  assert.equal(reminderDue(null, '2026-12-10T16:00:00Z', now), false);
  assert.equal(reminderDue('2026-12-11T16:00:00Z', '2026-12-01T00:00:00Z', now), false);
  const t = paymentRequestText({
    name: 'Sam Lee',
    kind: 'deposit',
    number: 'Q-2026-001',
    amount: 2845.77,
    etransferEmail: 'pay@x.ca',
  });
  assert.ok(t.startsWith('Hi Sam,') && t.includes('$2845.77') && t.includes('pay@x.ca'));
  console.log('shared.ts payment helpers ok');
}

{
  const { splitAmounts, pct } = await import('./shared.ts');
  assert.deepEqual(splitAmounts(100, [1 / 3, 1 / 3, 1 / 3]), [33.33, 33.33, 33.34]);
  assert.deepEqual(splitAmounts(5420.5, [0.5, 0.5]), [2710.25, 2710.25]);
  assert.deepEqual(splitAmounts(1000, [1]), [1000]);
  // $ entry: rate = amount / job, and the amount comes back to the cent
  assert.deepEqual(splitAmounts(999.99, [400 / 999.99, 599.99 / 999.99]), [400, 599.99]);
  // Rates short of 100% (a party cancelled): nobody silently absorbs the gap
  assert.deepEqual(splitAmounts(100, [0.5]), [50]);
  assert.equal(pct(1 / 3), '33.33%');
  console.log('shared.ts split helpers ok');
}

{
  // syncSplit path for a one-client job must equal the plain totals
  const { splitAmounts, computeTotals, round2 } = await import('./shared.ts');
  const items = [{ amount: 1234.565 }, { amount: 0.1 }, { amount: 0.2 }];
  const job = round2(items.reduce((t, li) => t + li.amount, 0));
  assert.deepEqual(
    computeTotals([{ amount: splitAmounts(job, [1])[0] }], 0.05),
    computeTotals(items, 0.05)
  );
  console.log('shared.ts single-party split ok');
}
