import type { CartItem } from "@/lib/types";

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