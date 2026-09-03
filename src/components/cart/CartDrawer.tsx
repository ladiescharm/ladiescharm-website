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
import { Minus, Plus, Trash2, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";

export function CartDrawer() {
  const { items, isOpen, closeCart, removeItem, updateQuantity, subtotal } =
    useCart();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent className="flex flex-col w-full sm:max-w-md bg-white border-l border-border">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="font-heading text-xl text-charcoal">
            Your Cart
          </SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-6">
            <div className="w-20 h-20 rounded-full bg-blush flex items-center justify-center">
              <ShoppingBag className="w-8 h-8 text-rose-petal" />
            </div>
            <p className="text-muted-foreground">Your Cart is empty</p>
            <Button
              onClick={closeCart}
              className="shimmer-btn bg-rose-petal hover:bg-velvet text-white"
            >
              Continue Shopping
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto py-4 space-y-4 px-6">
              {items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="flex gap-3 p-3 rounded-lg bg-champagne/50"
                >
                  <div className="relative w-20 h-20 rounded-md overflow-hidden bg-blush shrink-0">
                    <ProductImage
                      src={item.product.images[0]}
                      alt={item.product.name}
                      fill
                      className="object-cover"
                      sizes="80px"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-medium text-charcoal truncate">
                      {item.product.name}
                    </h4>
                    <p className="text-sm text-rose-petal font-semibold mt-0.5">
                      {formatPrice(item.product.price)}
                    </p>

                    {/* Customization details */}
                    {Object.entries(item.customizations).length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {Object.entries(item.customizations)
                          .sort(([a], [b]) => a.localeCompare(b))
                          .map(
                          ([key, value]) =>
                            value && (
                              <span
                                key={key}
                                className="text-xs px-1.5 py-0.5 bg-blush rounded text-velvet"
                              >
                                {key}: {value}
                              </span>
                            )
                        )}
                      </div>
                    )}

                    {item.specialNote && (
                      <p className="text-xs text-muted-foreground mt-1 italic truncate">
                        Note: {item.specialNote}
                      </p>
                    )}

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            updateQuantity(
                              item.cartItemId,
                              item.quantity - 1
                            )
                          }
                          disabled={item.quantity <= 1}
                          className="w-6 h-6 rounded-full border border-border flex items-center justify-center hover:bg-blush transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-sm w-8 text-center font-medium">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(
                              item.cartItemId,
                              item.quantity + 1
                            )
                          }
                          disabled={
                            item.quantity >=
                            (item.variantId !== null
                              ? item.product.variants.find(
                                  (v) => v.id === item.variantId
                                )?.stock ?? 0
                              : item.product.stockQuantity)
                          }
                          className="w-6 h-6 rounded-full border border-border flex items-center justify-center hover:bg-blush transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        onClick={() => removeItem(item.cartItemId)}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-4 space-y-3 px-6 pb-6">
              <div className="flex items-center justify-between text-base font-semibold">
                <span>Subtotal</span>
                <span className="text-rose-petal">{formatPrice(subtotal)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Shipping calculated at checkout
              </p>
              <div className="flex flex-col gap-2">
                <Link href="/checkout" onClick={closeCart}>
                  <Button className="w-full shimmer-btn bg-rose-petal hover:bg-velvet text-white h-11">
                    Checkout
                  </Button>
                </Link>
                <Link href="/cart" onClick={closeCart}>
                  <Button
                    variant="outline"
                    className="w-full h-11 border-rose-petal text-rose-petal hover:bg-blush"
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
