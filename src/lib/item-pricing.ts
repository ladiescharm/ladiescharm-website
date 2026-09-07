import type { CartItem } from "@/lib/types";

/**
 * Resolves the price the shopper actually sees for a cart line:
 * variant special_price > variant price (when a variant is selected),
 * else product price with product.compareAtPrice as the original.
 */
export function getItemPricing(item: CartItem): {
  effectivePrice: number;
  originalPrice: number | null;
} {
  const variant = item.variantId
    ? (item.product.variants.find((v) => v.id === item.variantId) ?? null)
    : null;
  if (variant) {
    const effectivePrice = variant.special_price ?? variant.price;
    const originalPrice =
      variant.special_price !== null && variant.special_price < variant.price
        ? variant.price
        : null;
    return { effectivePrice, originalPrice };
  }
  const effectivePrice = item.product.special_price ?? item.product.price;
  const originalPrice = item.product.compareAtPrice ?? null;
  return { effectivePrice, originalPrice };
}