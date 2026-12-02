import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBillSummary,
  calculateLineTotal,
  calculateStockVariance,
  formatMoney,
  resolveUnitPrice,
} from '../calculations.js';

describe('resolveUnitPrice', () => {
  it('uses custom price when provided', () => {
    assert.equal(resolveUnitPrice(250, 220), 220);
  });

  it('falls back to default price when custom price is null or undefined', () => {
    assert.equal(resolveUnitPrice(250, null), 250);
    assert.equal(resolveUnitPrice(250, undefined), 250);
  });
});

describe('calculateLineTotal', () => {
  it('deducts returned items from delivered quantity', () => {
    assert.equal(calculateLineTotal(10, 2, 150), 1200);
  });

  it('supports net credit when returned items exceed delivered items', () => {
    assert.equal(calculateLineTotal(2, 5, 100), -300);
  });
});

describe('calculateBillSummary', () => {
  it('computes net total, credit delta, and updated outlet balance', () => {
    const result = calculateBillSummary({
      lines: [
        { deliveredQty: 10, returnedQty: 2, unitPriceCents: 200 }, // 1600
        { deliveredQty: 5, returnedQty: 0, unitPriceCents: 500 },  // 2500
      ],
      previousBalanceCents: 1000,
      paidCashCents: 3000,
      paidTransferCents: 500,
    });

    assert.deepEqual(result.lineTotalsCents, [1600, 2500]);
    assert.equal(result.netTotalCents, 4100);
    assert.equal(result.creditDeltaCents, 600);
    assert.equal(result.newBalanceCents, 1600);
  });

  it('reduces previous balance when outlet overpays today bill', () => {
    const result = calculateBillSummary({
      lines: [{ deliveredQty: 4, returnedQty: 0, unitPriceCents: 500 }],
      previousBalanceCents: 1500,
      paidCashCents: 2500,
      paidTransferCents: 0,
    });

    assert.equal(result.netTotalCents, 2000);
    assert.equal(result.creditDeltaCents, -500);
    assert.equal(result.newBalanceCents, 1000);
  });
});

describe('calculateStockVariance', () => {
  it('returns 0 when dispatched equals delivered plus leftover fresh', () => {
    assert.equal(
      calculateStockVariance({ dispatchedQty: 30, deliveredQty: 24, leftoverFreshQty: 6 }),
      0,
    );
  });

  it('returns positive shortage when stock is missing', () => {
    assert.equal(
      calculateStockVariance({ dispatchedQty: 30, deliveredQty: 24, leftoverFreshQty: 4 }),
      2,
    );
  });
});

describe('formatMoney', () => {
  it('formats positive and negative cents cleanly', () => {
    assert.equal(formatMoney(1250, 'Rs.'), 'Rs. 12.50');
    assert.equal(formatMoney(-500), '-5.00');
  });
});
