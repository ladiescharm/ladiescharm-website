/**
 * Pure discount math shared by the checkout page, the checkout API route and
 * the stall-order action. No imports on purpose — keep it dependency-free.
 */

export type DiscountWinner = "coupon" | "sale" | null;

/**
 * Coupons never stack with the store-wide sale: whichever takes more off the
 * order wins. A tie goes to the sale so a coupon use isn't burned for nothing.
 */
export function pickBestDiscount(couponDiscount: number, saleDiscount: number): DiscountWinner {
  if (couponDiscount > saleDiscount) return "coupon";
  if (saleDiscount > 0) return "sale";
  return null;
}

/**
 * Splits an order-level discount across its lines in proportion to each line's
 * total, in whole paisa. Any leftover paisa goes to the largest lines first, so
 * the shares always add up to exactly `discount` (capped at the sum of the line
 * totals) and no share exceeds its own line.
 */
export function allocateDiscount(lineTotals: number[], discount: number): number[] {
  const totals = lineTotals.map((t) => Math.max(0, Math.round(t * 100)));
  const sum = totals.reduce((a, b) => a + b, 0);
  const discountPaisa = Math.min(Math.max(0, Math.round(discount * 100)), sum);
  if (sum <= 0 || discountPaisa <= 0) return lineTotals.map(() => 0);

  const shares = totals.map((t) => Math.floor((discountPaisa * t) / sum));
  let remainder = discountPaisa - shares.reduce((a, b) => a + b, 0);

  const largestFirst = totals.map((_, i) => i).sort((a, b) => totals[b] - totals[a]);
  for (const i of largestFirst) {
    if (remainder <= 0) break;
    const add = Math.min(totals[i] - shares[i], remainder);
    shares[i] += add;
    remainder -= add;
  }
  return shares.map((s) => s / 100);
}
