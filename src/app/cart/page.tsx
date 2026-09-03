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

/**
 * Returns the effective unit price and the original MRP for a cart item.
 * When a variant is set, its own price/special_price takes precedence over the
 * product-level figures. `originalPrice` is null when there is no discount.
 */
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

  // No variant — fall back to product-level pricing
  const effectivePrice = item.product.price;
  const originalPrice = item.product.compareAtPrice ?? null;
  return { effectivePrice, originalPrice };
}

// ─────────────────────────────────────────────────────────────────────────────

export default function CartPage() {
  const { items, removeItem, updateQuantity } = useCart();

  // Which cart items the shopper wants to order — starts with everything
  // selected. Carried into checkout so the pages stay in sync.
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

  // Total amount saved across all discounted items
  const totalSavings = selectedItems.reduce((sum, item) => {
    const { effectivePrice, originalPrice } = getItemPricing(item);
    if (!originalPrice) return sum;
    return sum + (originalPrice - effectivePrice) * item.quantity;
  }, 0);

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
        <Link href="/">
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

              return (
                <div
                  key={item.cartItemId}
                  className={`flex gap-4 p-4 bg-white rounded-2xl border border-border/50 ${selectedItemIds.has(item.cartItemId) ? "" : "opacity-60"}`}
                >
                  {/* Select */}
                  <div className="pt-10 shrink-0">
                    <Checkbox
                      checked={selectedItemIds.has(item.cartItemId)}
                      onCheckedChange={() => toggleItemSelected(item.cartItemId)}
                      aria-label={`Include ${item.product.name} in order`}
                    />
                  </div>
                  {/* Image */}
                  <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-xl overflow-hidden bg-linear-to-br from-blush to-champagne shrink-0">
                    {item.product.images[0] ? (
                      <ProductImage
                        src={item.product.images[0]}
                        alt={item.product.name}
                        fill
                        className="object-cover"
                        sizes="(max-width: 640px) 96px, 128px"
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
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/product/${item.product.slug}`}
                          className="text-sm font-semibold text-charcoal hover:text-rose-petal transition-colors line-clamp-1"
                        >
                          {item.product.name}
                        </Link>

                        {/* Price row */}
                        <div className="flex items-baseline gap-2 mt-1">
                          <p className="text-sm text-rose-petal font-semibold">
                            {formatPrice(effectivePrice)}
                          </p>
                          {originalPrice && (
                            <p className="text-xs text-muted-foreground line-through">
                              {formatPrice(originalPrice)}
                            </p>
                          )}
                        </div>

                        {/* Per-item savings badge */}
                        {itemSavings > 0 && (
                          <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
                            You save {formatPrice(itemSavings)}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => removeItem(item.cartItemId)}
                        className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Customizations */}
                    {Object.entries(item.customizations).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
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
                      <p className="text-xs text-muted-foreground mt-2 italic">
                        Note: {item.specialNote}
                      </p>
                    )}

                    {/* Quantity + line total */}
                    <div className="flex items-center justify-between mt-3">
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
                          disabled={
                            item.quantity >=
                            (item.variantId !== null
                              ? item.product.variants.find(
                                  (v) => v.id === item.variantId
                                )?.stock ?? 0
                              : item.product.stockQuantity)
                          }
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

                {/* Discount savings row */}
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
