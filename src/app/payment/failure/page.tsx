"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { XCircle, RotateCcw, ArrowLeft, Home } from "lucide-react";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Suspense } from "react";

function FailureContent() {
  const params = useSearchParams();
  const orderId = params.get("order_id") ?? "-";
  const reason = params.get("reason") ?? params.get("message") ?? null;

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full text-center space-y-6">
        {/* Error icon */}
        <div className="relative mx-auto w-32 h-32">
          <div className="absolute inset-0 rounded-full bg-red-100 animate-ping opacity-20" />
          <div className="relative w-32 h-32 rounded-full bg-red-50 border-4 border-red-200 flex items-center justify-center">
            <XCircle className="w-16 h-16 text-red-400" strokeWidth={1.5} />
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-bold text-charcoal">
            Payment Failed
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            We weren't able to process your payment. Your cart is still saved —
            you can try again or choose a different payment method.
          </p>
        </div>

        {/* Details card */}
        <div className="bg-white rounded-2xl border border-border/60 p-6 text-left space-y-4 shadow-sm">
          <div className="space-y-2 text-sm">
            {orderId !== "–" && (
              <div className="flex justify-between items-center pb-3 border-b border-border/50">
                <span className="text-muted-foreground">Order Reference</span>
                <span className="font-mono text-charcoal font-semibold text-xs">
                  {orderId}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Status</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                Failed
              </span>
            </div>
            {reason && (
              <div className="flex justify-between items-start gap-4">
                <span className="text-muted-foreground shrink-0">Reason</span>
                <span className="text-charcoal text-right text-xs">{reason}</span>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground bg-blush/30 rounded-xl px-4 py-3">
            💳 No money has been deducted. If you believe this is an error,
            please contact us or try again with a different payment method.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/checkout" className="flex-1">
            <ShimmerButton className="w-full gap-2">
              <RotateCcw className="w-4 h-4" />
              Try Again
            </ShimmerButton>
          </Link>
          <Link href="/cart" className="flex-1">
            <button className="w-full h-10 flex items-center justify-center gap-2 rounded-xl border border-border text-sm text-muted-foreground hover:border-rose-petal hover:text-rose-petal transition-colors">
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </button>
          </Link>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-rose-petal transition-colors"
        >
          <Home className="w-3.5 h-3.5" />
          Return to homepage
        </Link>
      </div>
    </div>
  );
}

export default function PaymentFailurePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ivory" />}>
      <FailureContent />
    </Suspense>
  );
}
