"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ShoppingBag, ArrowRight, Home } from "lucide-react";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { useCart } from "@/components/cart/CartProvider";
import { useEffect, Suspense } from "react";

function SuccessContent() {
  const params = useSearchParams();
  const { clearCart } = useCart();
  const orderId = params.get("order_id") ?? "–";

  // Clear the cart on successful payment
  useEffect(() => {
    clearCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full text-center space-y-6">
        {/* Animated success ring */}
        <div className="relative mx-auto w-32 h-32">
          <div className="absolute inset-0 rounded-full bg-green-100 animate-ping opacity-30" />
          <div className="relative w-32 h-32 rounded-full bg-green-50 border-4 border-green-200 flex items-center justify-center">
            <CheckCircle2 className="w-16 h-16 text-green-500" strokeWidth={1.5} />
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-bold text-charcoal">
            Payment Successful!
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Thank you for shopping with{" "}
            <span className="font-semibold text-rose-petal">Ladies Charm</span>.
            Your order has been confirmed and will be processed shortly.
          </p>
        </div>

        {/* Order card */}
        <div className="bg-white rounded-2xl border border-border/60 p-6 text-left space-y-4 shadow-sm">
          <div className="flex items-center gap-3 pb-3 border-b border-border/50">
            <div className="w-10 h-10 rounded-full bg-blush flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5 text-rose-petal" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">
                Order Reference
              </p>
              <p className="text-sm font-semibold text-charcoal font-mono">
                {orderId}
              </p>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Status</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                Confirmed
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Payment</span>
              <span className="font-medium text-charcoal">RapidPay</span>
            </div>
          </div>

          <p className="text-xs text-muted-foreground bg-blush/30 rounded-xl px-4 py-3">
            📦 You'll receive a confirmation and delivery updates via your
            provided contact details.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/" className="flex-1">
            <ShimmerButton className="w-full gap-2">
              Continue Shopping
              <ArrowRight className="w-4 h-4" />
            </ShimmerButton>
          </Link>
          <Link href="/" className="flex-1">
            <button className="w-full h-10 flex items-center justify-center gap-2 rounded-xl border border-border text-sm text-muted-foreground hover:border-rose-petal hover:text-rose-petal transition-colors">
              <Home className="w-4 h-4" />
              Go Home
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ivory" />}>
      <SuccessContent />
    </Suspense>
  );
}
