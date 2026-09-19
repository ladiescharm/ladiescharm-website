"use client";
import { formatPrice } from "@/lib/utils";

import { useCart } from "@/components/cart/CartProvider";
;
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { ProductRow } from "@/components/ui/ProductRow";
import { getItemPricing, getStoreSaleTotals } from "@/lib/item-pricing";

interface CartDrawerProps {
  storeSale?: { name: string; discountPercent: number } | null;
}

export function CartDrawer({ storeSale = null }: CartDrawerProps) {
  const { items, isOpen, closeCart, removeItem, updateQuantity } = useCart();

  // Same allocation the cart page and checkout use, so the drawer never
  // disagrees with what the shopper is charged.
  const totals = getStoreSaleTotals(
    items.map((item) => ({
      unitPrice: getItemPricing(item).effectivePrice,
      quantity: item.quantity,
    })),
    storeSale?.discountPercent ?? 0
  );

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent className="flex flex-col w-full sm:max-w-md bg-card border-l border-border">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="font-heading text-xl text-foreground">
            Your Cart
          </SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-4 sm:px-6">
            <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center">
              <ShoppingBag className="w-8 h-8 text-primary" />
            </div>
            <p className="text-muted-foreground">Your Cart is empty</p>
            <Button
              onClick={closeCart}
              className="shimmer-btn bg-primary hover:bg-velvet text-white"
            >
              Continue Shopping
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 min-w-0 overflow-y-auto py-4 space-y-4 px-4 sm:px-6">
              {items.map((item, index) => (
                <ProductRow
                  key={item.cartItemId}
                  item={item}
                  salePrice={totals.lines[index]?.discountedUnit}
                  quantity={item.quantity}
                  maxQuantity={
                    item.variantId !== null
                      ? item.product.variants.find(
                          (v) => v.id === item.variantId
                        )?.stock ?? 0
                      : item.product.stockQuantity
                  }
                  onQuantityChange={(q) => updateQuantity(item.cartItemId, q)}
                  onRemove={() => removeItem(item.cartItemId)}
                />
              ))}
            </div>

            <div className="border-t border-border pt-4 space-y-3 px-4 sm:px-6 pb-6">
              {totals.discount > 0 && (
                <>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatPrice(totals.subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-primary">
                    <span>
                      {storeSale?.name ?? "Sale"} ({storeSale?.discountPercent}% off)
                    </span>
                    <span className="font-medium">-{formatPrice(totals.discount)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-base font-semibold">
                <span>{totals.discount > 0 ? "Total" : "Subtotal"}</span>
                <span className="text-primary">{formatPrice(totals.total)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Shipping calculated at checkout
              </p>
              <div className="flex flex-col gap-2">
                <Link href="/checkout" onClick={closeCart}>
                  <Button className="w-full shimmer-btn bg-primary hover:bg-velvet text-white h-11">
                    Checkout
                  </Button>
                </Link>
                <Link href="/cart" onClick={closeCart}>
                  <Button
                    variant="outline"
                    className="w-full h-11 border-primary text-primary hover:bg-muted"
                  >
                    View Full Cart
                  </Button>
                </Link>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
