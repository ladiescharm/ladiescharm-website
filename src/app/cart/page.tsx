"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import { ProductRow } from "@/components/ui/ProductRow";
import { getItemPricing, getStoreSaleTotals } from "@/lib/item-pricing";
import { getLiveStoreSale } from "@/app/actions/coupons";
import { getPostExShippingConfig } from "@/app/admin/actions";
import {
  ShippingProgressBar,
  type ShippingThresholds,
} from "@/components/cart/ShippingProgressBar";
import { useCart } from "@/components/cart/CartProvider";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Separator } from "@/components/ui/separator";
import { ShoppingBag, ArrowLeft } from "lucide-react";
import {
  Empty,
  EmptyMedia,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";

export default function CartPage() {
  const { items, removeItem, updateQuantity, isLoading: cartLoading } = useCart();
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    () => new Set(items.map((i) => i.cartItemId))
  );
  const [storeSale, setStoreSale] = useState<{
    name: string;
    discountPercent: number;
    endsAt: string;
  } | null>(null);
  const [shippingThresholds, setShippingThresholds] =
    useState<ShippingThresholds | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getLiveStoreSale(), getPostExShippingConfig()])
      .then(([ss, sc]) => {
        if (cancelled) return;
        setStoreSale(ss);
        setShippingThresholds({
          freeShippingThreshold: sc.freeShippingThreshold,
          discountShippingThreshold: sc.discountShippingThreshold,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleItemSelected = (cartItemId: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(cartItemId)) next.delete(cartItemId);
      else next.add(cartItemId);
      return next;
    });
  };

  const selectedItems = items.filter((i) => selectedItemIds.has(i.cartItemId));
  const salePercent = storeSale?.discountPercent ?? 0;
  const allTotals = getStoreSaleTotals(
    items.map((item) => ({
      unitPrice: getItemPricing(item).effectivePrice,
      quantity: item.quantity,
    })),
    salePercent
  );
  const selectedTotals = getStoreSaleTotals(
    selectedItems.map((item) => ({
      unitPrice: getItemPricing(item).effectivePrice,
      quantity: item.quantity,
    })),
    salePercent
  );
  const { subtotal: selectedSubtotal, discount: storeSaleDiscount, total: cartTotal } =
    selectedTotals;
  const checkoutQuery = new URLSearchParams(
    selectedItems.map((i) => i.cartItemId).map((id) => ["items", id])
  ).toString();

  if (cartLoading) {
    return (
      <div className="min-h-[60vh] bg-background px-4">
        <div className="max-w-7xl mx-auto py-8 lg:py-12">
          <div className="h-8 w-32 bg-muted/60 rounded-lg animate-pulse mb-8" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 sm:gap-4 p-4 bg-card rounded-2xl border border-border/50">
                  <div className="w-5 h-5 rounded bg-muted/40 animate-pulse shrink-0" />
                  <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-xl bg-muted/40 animate-pulse shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-3/4 bg-muted/40 rounded animate-pulse" />
                    <div className="h-3 w-1/3 bg-muted/40 rounded animate-pulse" />
                    <div className="h-3 w-1/2 bg-muted/40 rounded animate-pulse" />
                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center border border-border rounded-lg">
                        <div className="w-8 h-8 bg-muted/30 rounded-l-lg animate-pulse" />
                        <div className="w-10 h-8 bg-muted/20 animate-pulse" />
                        <div className="w-8 h-8 bg-muted/30 rounded-r-lg animate-pulse" />
                      </div>
                      <div className="h-4 w-16 bg-muted/40 rounded animate-pulse" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div className="sticky top-24 bg-card rounded-2xl border border-border/50 p-6 space-y-4">
                <div className="h-5 w-32 bg-muted/60 rounded animate-pulse" />
                <div className="flex justify-between">
                  <div className="h-4 w-20 bg-muted/40 rounded animate-pulse" />
                  <div className="h-4 w-16 bg-muted/40 rounded animate-pulse" />
                </div>
                <div className="flex justify-between">
                  <div className="h-4 w-16 bg-muted/40 rounded animate-pulse" />
                  <div className="h-4 w-24 bg-muted/40 rounded animate-pulse" />
                </div>
                <div className="border-t border-border/50 pt-3">
                  <div className="flex justify-between">
                    <div className="h-5 w-16 bg-muted/60 rounded animate-pulse" />
                    <div className="h-5 w-20 bg-muted/60 rounded animate-pulse" />
                  </div>
                </div>
                <div className="h-12 w-full bg-muted/40 rounded-xl animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-background">
        <Empty>
          <EmptyMedia variant="icon">
            <ShoppingBag className="size-4" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>Your cart is empty</EmptyTitle>
            <EmptyDescription>
              Looks like you haven&apos;t added anything yet. Browse our
              collection and find something you love.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/shop">
              <ShimmerButton>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Continue Shopping
              </ShimmerButton>
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <h1 className="font-heading text-3xl font-bold text-foreground mb-8">
          Cart
        </h1>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-4 min-w-0">
            {items.map((item, index) => {
              const maxStock =
                item.variantId !== null
                  ? item.product.variants.find((v) => v.id === item.variantId)
                      ?.stock ?? 0
                  : item.product.stockQuantity;

              return (
                <ProductRow
                  key={item.cartItemId}
                  item={item}
                  salePrice={allTotals.lines[index]?.discountedUnit}
                  muted={!selectedItemIds.has(item.cartItemId)}
                  selected={selectedItemIds.has(item.cartItemId)}
                  onSelectedChange={() => toggleItemSelected(item.cartItemId)}
                  quantity={item.quantity}
                  maxQuantity={maxStock}
                  onQuantityChange={(q) => updateQuantity(item.cartItemId, q)}
                  onRemove={() => removeItem(item.cartItemId)}
                />
              );
            })}
          </div>

          {/* Order Summary */}
          <div>
            <div className="sticky top-24 bg-card rounded-2xl border border-border/50 p-4 sm:p-6">
              <h2 className="font-heading text-lg font-bold text-foreground mb-4 flex items-center justify-between">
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
                {storeSaleDiscount > 0 && (
                  <div className="flex justify-between text-primary">
                    <span>{storeSale?.name ?? "Sale"} ({storeSale?.discountPercent}% off)</span>
                    <span className="font-medium">-{formatPrice(storeSaleDiscount)}</span>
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
                  <span className="text-primary">{formatPrice(cartTotal)}</span>
                </div>
              </div>
              {shippingThresholds && (
                <ShippingProgressBar
                  className="mt-4"
                  subtotal={cartTotal}
                  freeThreshold={shippingThresholds.freeShippingThreshold}
                  discountThreshold={shippingThresholds.discountShippingThreshold}
                />
              )}
              {selectedItems.length === 0 && (
                <p className="text-xs text-destructive mt-3">
                  Select at least one item to proceed.
                </p>
              )}
              <Link
                href={`/checkout${selectedItems.length ? `?${checkoutQuery}` : ""}`}
                className={`block mt-6 ${selectedItems.length === 0 ? "pointer-events-none opacity-50" : ""}`}
              >
                <ShimmerButton className="w-full">
                  Proceed to Checkout
                </ShimmerButton>
              </Link>
              <Link
                href="/shop"
                className="block mt-3 text-center text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <ArrowLeft className="w-4 h-4 inline-block align-text-bottom mr-1" /> Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}