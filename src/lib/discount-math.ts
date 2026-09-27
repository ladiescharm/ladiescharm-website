/**
 * Pure discount math shared by the checkout page, the checkout API route and
 * the stall-order and manual-order actions. No imports on purpose — keep it
 * dependency-free.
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
 * The order-total arithmetic for the manual-order path. The discount is capped
 * at the goods subtotal (orders_discount_within_subtotal) so it can never
 * exceed the goods, and floored at zero so a negative figure cannot inflate the
 * total; the total is floored at zero in turn. Shipping is taken as given —
 * callers that read it off a form floor it themselves.
 *
 * This is NOT the single source of truth for order totals. Its callers are
 * createManualOrder (which writes the order) and ManualOrderClient (the live
 * total the admin sees while filling the form, so the preview and the stored
 * order cannot drift), and scripts/check-manual-order-math.ts is the only thing
 * that guards it — this function's body, not its call sites. The checkout API
 * route still inlines the same arithmetic instead. The route's variant floors
 * the total without capping the discount, but the fixed-amount coupon value it
 * discounts by is already clamped to the subtotal (coupons.ts:283), so
 * repointing the route here would usually add a backstop rather than change any
 * customer-visible outcome; orders_discount_within_subtotal is the last line of
 * defence on that path either way. None of it turns the check script red.
 */
export function orderTotals(
  subtotal: number,
  shipping: number,
  discount: number
): { discount: number; total: number } {
  const capped = Math.min(subtotal, Math.max(0, discount));
  return { discount: capped, total: Math.max(0, subtotal + shipping - capped) };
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
