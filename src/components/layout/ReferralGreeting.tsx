"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Sparkles, Tag, Check, Copy, X, Gift } from "lucide-react";
import { toast } from "sonner";

export function ReferralGreeting() {
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const rParam = searchParams.get("r");
      const hasSeenReferral = sessionStorage.getItem("seen_referral_greeting_c");

      if (rParam === "c" && !hasSeenReferral) {
        setOpen(true);
        // Pre-save promo code into localStorage for checkout
        localStorage.setItem("applied_promo_code", "CHARM15");
        sessionStorage.setItem("seen_referral_greeting_c", "true");
      }
    } catch (e) {
      // ignore
    }
  }, [searchParams]);

  if (!open) return null;

  const handleCopyAndClose = () => {
    try {
      navigator.clipboard.writeText("CHARM15");
      localStorage.setItem("applied_promo_code", "CHARM15");
      setCopied(true);
      toast.success("Promo code CHARM15 copied! It will be automatically applied at checkout.");
      setTimeout(() => {
        setOpen(false);
      }, 1200);
    } catch (err) {
      setOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-300">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-rose-petal/20 overflow-hidden text-charcoal">
        {/* Top Decorative Gradient Accent */}
        <div className="h-3 bg-gradient-to-r from-velvet via-rose-petal to-blush" />

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute top-5 right-4 text-muted-foreground hover:text-charcoal p-1.5 rounded-full hover:bg-blush/30 transition-colors"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-rose-petal/10 text-rose-petal ring-8 ring-rose-petal/5 mx-auto">
            <Gift className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h2 className="font-heading text-2xl font-bold text-charcoal">
              Thanks for Visiting Us! 🎉
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              We are delighted to have you here! Use promo code{" "}
              <span className="font-mono font-bold text-rose-petal">CHARM15</span> to get{" "}
              <strong className="text-charcoal font-semibold">15% OFF</strong> on your first 3 orders.
            </p>
          </div>

          {/* Code Highlight Box */}
          <div className="p-4 rounded-xl bg-blush/20 border border-rose-petal/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-left">
              <Tag className="w-5 h-5 text-rose-petal shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block">
                  Promo Code
                </span>
                <span className="font-mono text-lg font-bold text-charcoal tracking-wider">
                  CHARM15
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyAndClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-rose-petal text-white hover:bg-rose-petal/90 transition-all flex items-center gap-1.5 shadow-sm shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </>
              )}
            </button>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleCopyAndClose}
              className="w-full py-2.5 px-4 text-xs font-semibold text-charcoal bg-champagne hover:bg-champagne/80 rounded-xl transition-all shadow-xs"
            >
              Start Shopping Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
