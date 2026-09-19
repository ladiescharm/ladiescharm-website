import type { CartItem } from "@/lib/types";
import { applyPercentage } from "@/lib/utils";

/**
 * Resolves the price the shopper actually sees for a cart line. Per-product
 * discounts no longer exist — everything sells at full price and discounts
 * are storewide-only (see getLiveStoreSale).
 */
export function getItemPricing(item: CartItem): { effectivePrice: number } {
  const variant = item.variantId
    ? (item.product.variants.find((v) => v.id === item.variantId) ?? null)
    : null;
  const effectivePrice = variant ? variant.price : item.product.price;
  return { effectivePrice };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The ONE place a store-wide sale turns a full unit price into a sale unit
 * price: the exact percentage off, then charm-rounded (ends in 9 or 5). Shelf
 * cards, the product page, price filter/sort, cart, checkout and the server
 * all go through this, so a price shown anywhere is the price charged.
 * Never returns more than the original price.
 */
export function getSaleUnitPrice(price: number, discountPercent: number): number {
  if (!(discountPercent > 0) || !(price > 0)) return price;
  return Math.min(price, applyPercentage(price, -discountPercent, true));
}

/** "20" for 20, "12.5" for 12.5 — never rounds a fractional sale up to 13. */
export function formatSalePercent(discountPercent: number): string {
  return String(Math.round(discountPercent * 10) / 10);
}

export type StoreSaleLine = { unitPrice: number; quantity: number };

export type StoreSaleTotals = {
  subtotal: number;
  /** Sum of (full unit price − sale unit price) × quantity over all lines. */
  discount: number;
  total: number;
  /** Per-line sale unit price and line total (unit × quantity). */
  lines: { discountedUnit: number; discountedTotal: number }[];
};

/**
 * Store-wide sale money for a set of cart lines. Each line is priced with
 * getSaleUnitPrice, so unit prices are always the same whole-rupee charm
 * prices shown on the shelf and `discountedUnit × quantity === discountedTotal`
 * with no allocation step.
 */
export function getStoreSaleTotals(
  lines: StoreSaleLine[],
  discountPercent: number
): StoreSaleTotals {
  const percent = discountPercent > 0 ? discountPercent : 0;

  const priced = lines.map((l) => {
    const discountedUnit = getSaleUnitPrice(l.unitPrice, percent);
    return { discountedUnit, discountedTotal: round2(discountedUnit * l.quantity) };
  });

  const subtotal = round2(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
  const total = round2(priced.reduce((sum, l) => sum + l.discountedTotal, 0));

  return { subtotal, discount: round2(subtotal - total), total, lines: priced };
}
