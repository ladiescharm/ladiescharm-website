"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  XCircle,
  RotateCcw,
  ArrowLeft,
  Home,
  ShieldAlert,
  HelpCircle,
  CreditCard,
  RefreshCw,
} from "lucide-react";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Suspense, useEffect } from "react";
import { Separator } from "@/components/ui/separator";
import { markPaymentFailure } from "./actions";

function FailureContent() {
  const params = useSearchParams();
  const orderId = params.get("order_id") ?? "-";
  const reason = params.get("reason") ?? params.get("message") ?? null;

  useEffect(() => {
    if (orderId && orderId !== "-") {
      markPaymentFailure(orderId).catch(console.error);
    }
  }, [orderId]);

  return (
    <div className="min-h-screen bg-background">
      {/* Decorative top gradient bar */}
      <div className="h-1.5 bg-gradient-to-r from-red-300 via-rose-400 to-red-300" />

      <div className="flex items-center justify-center px-4 py-12 lg:py-20">
        <div className="max-w-lg w-full space-y-8">
          {/* Hero section */}
          <div className="text-center space-y-5">
            {/* Animated error icon */}
            <div className="relative mx-auto w-28 h-28">
              <div className="absolute inset-0 rounded-full bg-red-200/40 animate-ping opacity-20" />
              <div className="absolute -inset-3 rounded-full bg-gradient-to-br from-red-100/50 to-rose-50/30 blur-md" />
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-red-50 to-rose-50 border-2 border-red-200/80 flex items-center justify-center shadow-lg shadow-red-100/50">
                <XCircle
                  className="w-14 h-14 text-red-400"
                  strokeWidth={1.5}
                />
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
                Payment Unsuccessful
              </h1>
              <p className="text-muted-foreground text-sm leading-relaxed max-w-sm mx-auto">
                We weren&apos;t able to process your payment. Don&apos;t worry
                — your cart is still saved and no money was charged.
              </p>
            </div>
          </div>

          {/* Details card */}
          <div className="bg-card rounded-2xl border border-border/50 shadow-sm overflow-hidden">
            {/* Card header */}
            <div className="bg-gradient-to-r from-red-50 to-rose-50/50 px-6 py-4 border-b border-red-100/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-card border border-red-200/50 flex items-center justify-center shadow-sm">
                  <ShieldAlert className="w-5 h-5 text-red-500" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
                    Transaction Details
                  </p>
                  <p className="text-sm font-bold text-foreground font-mono tracking-wide">
                    {orderId}
                  </p>
                </div>
              </div>
            </div>

            {/* Card body */}
            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Status
                  </p>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                    Failed
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Charged
                  </p>
                  <p className="text-sm font-medium text-green-600">
                    Rs. 0.00
                  </p>
                </div>
              </div>

              {reason && (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                      Reason
                    </p>
                    <p className="text-sm text-foreground">{reason}</p>
                  </div>
                </>
              )}

              <Separator />

              {/* Suggestions */}
              <div className="space-y-0">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wider mb-3">
                  What you can try
                </p>
                <div className="space-y-3">
                  {[
                    {
                      icon: RefreshCw,
                      title: "Try again",
                      desc: "Sometimes a retry is all it takes",
                    },
                    {
                      icon: CreditCard,
                      title: "Use a different payment method",
                      desc: "Switch to another card or wallet",
                    },
                    {
                      icon: HelpCircle,
                      title: "Contact your bank",
                      desc: "Your bank may have blocked the transaction",
                    },
                  ].map((tip, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-muted/50 border border-border/30 flex items-center justify-center shrink-0">
                        <tip.icon className="w-4 h-4 text-primary" />
                      </div>
                      <div className="pt-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {tip.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {tip.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Card footer */}
            <div className="bg-muted/20 border-t border-border/30 px-6 py-4">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  No money has been deducted from your account. If you believe
                  this is an error, please contact our support team for
                  assistance.
                </p>
              </div>
            </div>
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
              <button className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:border-primary hover:text-primary transition-all hover:shadow-sm">
                <ArrowLeft className="w-4 h-4" />
                Back to Cart
              </button>
            </Link>
          </div>

          <div className="text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              Return to homepage
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PaymentFailurePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <FailureContent />
    </Suspense>
  );
}
