/**
 * Pure financial and inventory reconciliation math shared across API, web, and mobile.
 */

export interface BillLineInput {
  deliveredQty: number;
  returnedQty: number;
  unitPriceCents: number;
}

export interface BillSummary {
  lineTotalsCents: number[];
  netTotalCents: number;
  creditDeltaCents: number;
  newBalanceCents: number;
}

/**
 * Resolves the effective unit price for an item at a given outlet.
 * Falls back to the item's standard wholesale price if no custom override exists.
 */
export function resolveUnitPrice(
  defaultPriceCents: number,
  customPriceCents: number | null | undefined,
): number {
  return customPriceCents ?? defaultPriceCents;
}

/**
 * Computes billable quantity (never negative) and line total in cents.
 */
export function calculateLineTotal(
  deliveredQty: number,
  returnedQty: number,
  unitPriceCents: number,
): number {
  const safeDelivered = Math.max(0, Math.trunc(deliveredQty));
  const safeReturned = Math.max(0, Math.trunc(returnedQty));
  const billableQty = safeDelivered - safeReturned;
  return billableQty * Math.max(0, Math.trunc(unitPriceCents));
}

/**
 * Computes the complete bill summary and updated outlet credit balance.
 * Negative creditDeltaCents means the outlet paid down part of a previous balance.
 */
export function calculateBillSummary(params: {
  lines: BillLineInput[];
  previousBalanceCents: number;
  paidCashCents: number;
  paidTransferCents: number;
}): BillSummary {
  const lineTotalsCents = params.lines.map((line) =>
    calculateLineTotal(line.deliveredQty, line.returnedQty, line.unitPriceCents),
  );
  const netTotalCents = lineTotalsCents.reduce((sum, val) => sum + val, 0);
  const paidNowCents =
    Math.max(0, Math.trunc(params.paidCashCents)) +
    Math.max(0, Math.trunc(params.paidTransferCents));
  const creditDeltaCents = netTotalCents - paidNowCents;
  const newBalanceCents = params.previousBalanceCents + creditDeltaCents;

  return {
    lineTotalsCents,
    netTotalCents,
    creditDeltaCents,
    newBalanceCents,
  };
}

export interface RiderStockReconciliationInput {
  dispatchedQty: number;
  deliveredQty: number;
  leftoverFreshQty: number;
}

/**
 * Computes fresh stock variance for a rider's item at end of day.
 * Spoiled/returned items from outlets are tracked separately so they are not
 * mixed into fresh sellable stock. Zero variance means all dispatched stock is accounted for.
 */
export function calculateStockVariance(input: RiderStockReconciliationInput): number {
  return input.dispatchedQty - input.deliveredQty - input.leftoverFreshQty;
}

/**
 * Formats integer cents as a readable currency string (e.g., 1250 -> "12.50").
 */
export function formatMoney(cents: number, currencySymbol = ''): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const formatted = (abs / 100).toFixed(2);
  return currencySymbol ? `${sign}${currencySymbol} ${formatted}` : `${sign}${formatted}`;
}
