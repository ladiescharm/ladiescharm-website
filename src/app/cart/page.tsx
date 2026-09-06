"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { useCart } from "@/components/cart/CartProvider";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Minus, Plus, Trash2, ShoppingBag, ArrowLeft } from "lucide-react";
import type { CartItem } from "@/lib/types";

// ── Helpers ──────────────────────────────────────────────────────────────────
function getItemPricing(item: CartItem): {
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
  const effectivePrice = item.product.price;
  const originalPrice = item.product.compareAtPrice ?? null;
  return { effectivePrice, originalPrice };
}
// ─────────────────────────────────────────────────────────────────────────────

export default function CartPage() {
  const { items, removeItem, updateQuantity, isLoading: cartLoading } = useCart();
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set(items.map((i) => i.cartItemId))
  );

  const toggleItemSelected = (cartItemId: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(cartItemId)) next.delete(cartItemId);
      else next.add(cartItemId);
      return next;
    });
  };

  const selectedItems = items.filter((i) => selectedItemIds.has(i.cartItemId));
  const selectedSubtotal = selectedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const checkoutQuery = new URLSearchParams(
    selectedItems.map((i) => i.cartItemId).map((id) => ["items", id])
  ).toString();
  const totalSavings = selectedItems.reduce((sum, item) => {
    const { effectivePrice, originalPrice } = getItemPricing(item);
    if (!originalPrice) return sum;
    return sum + (originalPrice - effectivePrice) * item.quantity;
  }, 0);

  if (cartLoading) {
    return (
      <div className="min-h-[60vh] bg-ivory px-4">
        <div className="max-w-7xl mx-auto py-8 lg:py-12">
          <div className="h-8 w-32 bg-blush/60 rounded-lg animate-pulse mb-8" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 sm:gap-4 p-4 bg-white rounded-2xl border border-border/50">
                  <div className="w-5 h-5 rounded bg-blush/40 animate-pulse shrink-0" />
                  <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-xl bg-blush/40 animate-pulse shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-3/4 bg-blush/40 rounded animate-pulse" />
                    <div className="h-3 w-1/3 bg-blush/40 rounded animate-pulse" />
                    <div className="h-3 w-1/2 bg-blush/40 rounded animate-pulse" />
                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center border border-border rounded-lg">
                        <div className="w-8 h-8 bg-blush/30 rounded-l-lg animate-pulse" />
                        <div className="w-10 h-8 bg-blush/20 animate-pulse" />
                        <div className="w-8 h-8 bg-blush/30 rounded-r-lg animate-pulse" />
                      </div>
                      <div className="h-4 w-16 bg-blush/40 rounded animate-pulse" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div className="sticky top-24 bg-white rounded-2xl border border-border/50 p-6 space-y-4">
                <div className="h-5 w-32 bg-blush/60 rounded animate-pulse" />
                <div className="flex justify-between">
                  <div className="h-4 w-20 bg-blush/40 rounded animate-pulse" />
                  <div className="h-4 w-16 bg-blush/40 rounded animate-pulse" />
                </div>
                <div className="flex justify-between">
                  <div className="h-4 w-16 bg-blush/40 rounded animate-pulse" />
                  <div className="h-4 w-24 bg-blush/40 rounded animate-pulse" />
                </div>
                <div className="border-t border-border/50 pt-3">
                  <div className="flex justify-between">
                    <div className="h-5 w-16 bg-blush/60 rounded animate-pulse" />
                    <div className="h-5 w-20 bg-blush/60 rounded animate-pulse" />
                  </div>
                </div>
                <div className="h-12 w-full bg-blush/40 rounded-xl animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 bg-ivory">
        <div className="w-24 h-24 rounded-full bg-blush flex items-center justify-center">
          <ShoppingBag className="w-10 h-10 text-rose-petal" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-charcoal">
          Your cart is empty
        </h1>
        <p className="text-muted-foreground text-center max-w-sm">
          Looks like you haven&apos;t added anything yet. Browse our collection
          and find something you love.
        </p>
        <Link href="/shop">
          <ShimmerButton>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Continue Shopping
          </ShimmerButton>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <h1 className="font-heading text-3xl font-bold text-charcoal mb-8">
          Cart
        </h1>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => {
              const { effectivePrice, originalPrice } = getItemPricing(item);
              const itemSavings = originalPrice
                ? (originalPrice - effectivePrice) * item.quantity
                : 0;
              const maxStock =
                item.variantId !== null
                  ? item.product.variants.find((v) => v.id === item.variantId)
                      ?.stock ?? 0
                  : item.product.stockQuantity;

              return (
                <div
                  key={item.cartItemId}
                  className={`flex gap-3 sm:gap-4 p-4 bg-white rounded-2xl border border-border/50 transition-opacity ${
                    selectedItemIds.has(item.cartItemId) ? "" : "opacity-60"
                  }`}
                >
                  {/* Select — vertically centered against the image, not a magic-number offset */}
                  <div className="flex items-center shrink-0">
                    <Checkbox
                      checked={selectedItemIds.has(item.cartItemId)}
                      onCheckedChange={() => toggleItemSelected(item.cartItemId)}
                      aria-label={`Include ${item.product.name} in order`}
                    />
                  </div>

                  {/* Image */}
                  <div className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-linear-to-br from-blush to-champagne shrink-0">
                    {item.product.images[0] ? (
                      <ProductImage
                        src={item.product.images[0]}
                        alt={item.product.name}
                        fill
                        className="object-cover"
                        sizes="(max-width: 640px) 80px, 112px"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="font-heading text-3xl text-rose-petal/20">
                          {item.product.name.charAt(0)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    {/* Title + remove */}
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/product/${item.product.slug}`}
                        className="text-sm font-semibold text-charcoal hover:text-rose-petal transition-colors line-clamp-1 pr-2"
                      >
                        {item.product.name}
                      </Link>
                      <button
                        onClick={() => removeItem(item.cartItemId)}
                        className="p-1.5 -mr-1.5 -mt-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors shrink-0"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Price row */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm text-rose-petal font-semibold">
                        {formatPrice(effectivePrice)}
                      </p>
                      {originalPrice && (
                        <p className="text-xs text-muted-foreground line-through">
                          {formatPrice(originalPrice)}
                        </p>
                      )}
                      {itemSavings > 0 && (
                        <span className="inline-flex items-center text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
                          You save {formatPrice(itemSavings)}
                        </span>
                      )}
                    </div>

                    {/* Customizations */}
                    {Object.entries(item.customizations).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(item.customizations)
                          .sort(([a], [b]) => a.localeCompare(b))
                          .map(
                            ([key, value]) =>
                              value && (
                                <span
                                  key={key}
                                  className="text-xs px-2 py-1 bg-blush/70 rounded-md text-velvet capitalize"
                                >
                                  {key}: {value}
                                </span>
                              )
                          )}
                      </div>
                    )}

                    {item.specialNote && (
                      <p className="text-xs text-muted-foreground italic line-clamp-2">
                        Note: {item.specialNote}
                      </p>
                    )}

                    {/* Quantity + line total — stacks on very narrow screens instead of squeezing */}
                    <div className="flex items-center justify-between gap-2 mt-auto pt-1 flex-wrap">
                      <div className="flex items-center border border-border rounded-lg">
                        <button
                          onClick={() =>
                            updateQuantity(item.cartItemId, item.quantity - 1)
                          }
                          disabled={item.quantity <= 1}
                          className="w-8 h-8 flex items-center justify-center hover:bg-blush transition-colors rounded-l-lg disabled:opacity-40 disabled:cursor-not-allowed"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-10 text-center text-sm font-medium">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(item.cartItemId, item.quantity + 1)
                          }
                          disabled={item.quantity >= maxStock}
                          className="w-8 h-8 flex items-center justify-center hover:bg-blush transition-colors rounded-r-lg disabled:opacity-40 disabled:cursor-not-allowed"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-sm font-semibold text-charcoal">
                          {formatPrice(effectivePrice * item.quantity)}
                        </span>
                        {originalPrice && (
                          <p className="text-xs text-muted-foreground line-through">
                            {formatPrice(originalPrice * item.quantity)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Order Summary */}
          <div>
            <div className="sticky top-24 bg-white rounded-2xl border border-border/50 p-6">
              <h2 className="font-heading text-lg font-bold text-charcoal mb-4 flex items-center justify-between">
                Order Summary
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedItemIds(
                        selectedItemIds.size === items.length
                          ? new Set()
                          : new Set(items.map((i) => i.cartItemId))
                      )
                    }
                    className="text-xs font-medium text-primary hover:underline font-sans"
                  >
                    {selectedItemIds.size === items.length ? "Deselect all" : "Select all"}
                  </button>
                )}
              </h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatPrice(selectedSubtotal)}</span>
                </div>
                {totalSavings > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span className="font-medium">Discount</span>
                    <span className="font-semibold">
                      − {formatPrice(totalSavings)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="text-xs text-muted-foreground">
                    Calculated at checkout
                  </span>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-bold">
                  <span>Sub Total</span>
                  <span className="text-rose-petal">{formatPrice(selectedSubtotal)}</span>
                </div>
              </div>
              {selectedItems.length === 0 && (
                <p className="text-xs text-destructive mt-3">
                  Select at least one item to proceed.
                </p>
              )}
              <Link
                href={`/checkout${selectedItems.length ? `?${checkoutQuery}` : ""}`}
                className={`block mt-6 ${selectedItems.length === 0 ? "pointer-events-none opacity-50" : ""}`}
              >
                <ShimmerButton size="lg" className="w-full">
                  Proceed to Checkout
                </ShimmerButton>
              </Link>
              <Link
                href="/shop"
                className="block mt-3 text-center text-sm text-muted-foreground hover:text-rose-petal transition-colors"
              >
                ← Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}