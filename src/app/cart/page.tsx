"use client";

import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/components/cart/CartProvider";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { formatPrice } from "@/lib/data/products";
import { Separator } from "@/components/ui/separator";
import { Minus, Plus, Trash2, ShoppingBag, ArrowLeft } from "lucide-react";

export default function CartPage() {
  const { items, removeItem, updateQuantity, subtotal } = useCart();

  const shippingCost = subtotal >= 3000 ? 0 : 200;
  const total = subtotal + shippingCost;

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 bg-ivory">
        <div className="w-24 h-24 rounded-full bg-blush flex items-center justify-center">
          <ShoppingBag className="w-10 h-10 text-rose-petal" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-charcoal">
          Your bag is empty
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
          Shopping Bag
        </h1>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => (
              <div
                key={item.cartItemId}
                className="flex gap-4 p-4 bg-white rounded-2xl border border-border/50"
              >
                {/* Image */}
                <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-xl overflow-hidden bg-linear-to-br from-blush to-champagne shrink-0">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-heading text-3xl text-rose-petal/20">
                      {item.product.name.charAt(0)}
                    </span>
                  </div>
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
                      <p className="text-sm text-rose-petal font-semibold mt-1">
                        {formatPrice(item.product.price)}
                      </p>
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
                      {Object.entries(item.customizations).map(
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

                  {/* Quantity */}
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-border rounded-lg">
                      <button
                        onClick={() =>
                          updateQuantity(item.cartItemId, item.quantity - 1)
                        }
                        className="w-8 h-8 flex items-center justify-center hover:bg-blush transition-colors rounded-l-lg"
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
                        className="w-8 h-8 flex items-center justify-center hover:bg-blush transition-colors rounded-r-lg"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-charcoal">
                      {formatPrice(item.product.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary */}
          <div>
            <div className="sticky top-24 bg-white rounded-2xl border border-border/50 p-6">
              <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
                Order Summary
              </h2>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="font-medium">
                    {shippingCost === 0 ? (
                      <span className="text-green-600">Free</span>
                    ) : (
                      formatPrice(shippingCost)
                    )}
                  </span>
                </div>
                {subtotal < 3000 && (
                  <p className="text-xs text-muted-foreground bg-blush/50 rounded-lg p-2">
                    Add {formatPrice(3000 - subtotal)} more for free shipping
                  </p>
                )}
                <Separator />
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span className="text-rose-petal">{formatPrice(total)}</span>
                </div>
              </div>

              <Link href="/checkout" className="block mt-6">
                <ShimmerButton size="lg" className="w-full">
                  Proceed to Checkout
                </ShimmerButton>
              </Link>

              <Link
                href="/"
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
