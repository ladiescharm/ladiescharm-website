"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnnouncementConfig } from "@/lib/announcement";
import { collectDiscountCode } from "@/app/actions/coupons";
import { Tag, Check, Sparkles, UserPlus, Loader2 } from "lucide-react";
import type { User } from "@supabase/supabase-js";

// `user` is passed down from the server (RootLayout → Header), which already
// computes the real, non-anonymous user once per request — no client-side
// re-fetch needed here.
export function AnnouncementPopup({ config, user }: { config: AnnouncementConfig["popup"]; user: User | null }) {
  const [open, setOpen] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isReferral, setIsReferral] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isCollecting, setIsCollecting] = useState(false);
  const searchParams = useSearchParams();
  const isSignedUp = Boolean(user && !user.is_anonymous);

  // Clicking the hero's "Get 15% Off" re-opens the referral popup even when
  // the URL is already `/?r=c` (identical-URL Link navigation is a no-op, so
  // the searchParams effect below never re-fires).
  useEffect(() => {
    const onOpenReferral = () => {
      setIsReferral(true);
      setOpen(true);
    };
    window.addEventListener("charm:open-referral", onOpenReferral);
    return () => window.removeEventListener("charm:open-referral", onOpenReferral);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Direct search check + Next.js searchParams check for bulletproof detection of ?r=c
    const urlParams = new URLSearchParams(window.location.search);
    const rParam = searchParams?.get("r") || urlParams.get("r");

    if (rParam === "c") {
      setIsReferral(true);
      setOpen(true);
      return;
    }

    if (!config.enabled || !config.imageUrl) return;

    // Respect 12-hour dismissal window
    try {
      const stored = localStorage.getItem("announcement_popup_dismissed");
      if (stored && Date.now() - parseInt(stored, 10) < 12 * 60 * 60 * 1000) return;
    } catch (e) {}

    setImageLoaded(false);
    const img = new window.Image();
    img.src = config.imageUrl;
    if (img.complete) {
      setImageLoaded(true);
    } else {
      img.onload = () => setImageLoaded(true);
    }
  }, [config.enabled, config.imageUrl, searchParams]);

  useEffect(() => {
    if (!isReferral && config.enabled && imageLoaded && typeof window !== "undefined" && ["/", "/shop"].includes(window.location.pathname)) {
      setOpen(true);
    }
  }, [config.enabled, imageLoaded, isReferral]);

  const handleDismiss = () => {
    setOpen(false);
    if (isReferral) {
      // Strip `?r=c` from the URL once the referral popup is dismissed.
      const url = new URL(window.location.href);
      if (url.searchParams.get("r") === "c") {
        url.searchParams.delete("r");
        window.history.replaceState(null, "", url.toString());
      }
    } else {
      try {
        localStorage.setItem("announcement_popup_dismissed", String(Date.now()));
      } catch (e) {}
    }
  };

  const handleCopyCode = async () => {
    setIsCollecting(true);
    try {
      navigator.clipboard.writeText("CHARM15");
      localStorage.setItem("applied_promo_code", "CHARM15");
      // Persist the collection to the user's account so it shows on the profile.
      await collectDiscountCode("CHARM15");
      setCopied(true);
      setTimeout(() => handleDismiss(), 1200);
    } catch (e) {
      handleDismiss();
    } finally {
      setIsCollecting(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={handleDismiss}>
      <DialogContent
        showCloseButton
        closeButtonClassName="bg-white/90 text-charcoal hover:bg-white shadow-md rounded-full"
        overlayClassName="supports-backdrop-filter:backdrop-blur-none"
        className={
          isReferral
            ? "max-w-sm sm:max-w-md p-0 overflow-hidden bg-transparent border-0 ring-0"
            : "max-w-sm sm:max-w-md p-0 overflow-hidden bg-transparent ring-0"
        }
      >
        <DialogTitle className="sr-only">
          {isReferral ? "Thanks for Visiting Us!" : config.alt}
        </DialogTitle>

        {isReferral && !isSignedUp ? (
          <div className="relative overflow-hidden bg-linear-to-b from-[#FFFDF9] via-[#FAF6F0] to-[#FFFDF9] p-6 sm:p-8 text-center rounded-2xl border border-[#E8D5C4] shadow-2xl text-charcoal">
            {/* Top Metallic Glow Accent */}
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-rose-petal/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-champagne/40 blur-2xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Category Badge */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-rose-petal/10 border border-rose-petal/20 text-rose-petal text-[10px] font-semibold uppercase tracking-[0.2em] mx-auto">
                <Sparkles className="w-3 h-3 text-rose-petal" />
                <span>Exclusive Welcome Gift</span>
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-charcoal tracking-tight">
                  Get 15% Off
                </h2>
                <p className="text-xs sm:text-sm text-charcoal/70 leading-relaxed max-w-sm mx-auto">
                  Sign up for a free account and unlock an extra{" "}
                  <strong className="text-charcoal font-semibold">15% OFF</strong> on your first 3 orders across our entire collection.
                </p>
              </div>

              {/* Coupon Ticket Pass */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white/95 backdrop-blur-xs border border-dashed border-rose-petal/30 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blush/50 flex items-center justify-center text-rose-petal shrink-0 border border-rose-petal/10">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-widest block">
                      PROMO CODE
                    </span>
                    <span className="font-mono text-xl font-extrabold text-charcoal tracking-[0.15em]">
                      CHARM15
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleDismiss();
                    window.location.href = "/register?redirect=%2F%3Fr%3Dc";
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold rounded-xl bg-charcoal hover:bg-charcoal/90 text-ivory transition-colors flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" /> Sign Up & Collect
                </button>
              </div>

              {/* Footer Action */}
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-block text-xs font-medium text-muted-foreground hover:text-charcoal underline underline-offset-4 transition-colors cursor-pointer"
              >
                Continue to Store
              </button>
            </div>
          </div>
        ) : isReferral && isSignedUp ? (
          <div className="relative overflow-hidden bg-linear-to-b from-[#FFFDF9] via-[#FAF6F0] to-[#FFFDF9] p-6 sm:p-8 text-center rounded-2xl border border-[#E8D5C4] shadow-2xl text-charcoal">
            {/* Top Metallic Glow Accent */}
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-rose-petal/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-champagne/40 blur-2xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Category Badge */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-rose-petal/10 border border-rose-petal/20 text-rose-petal text-[10px] font-semibold uppercase tracking-[0.2em] mx-auto">
                <Sparkles className="w-3 h-3 text-rose-petal" />
                <span>Exclusive Welcome Gift</span>
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-charcoal tracking-tight">
                  Thank You For Visiting Us
                </h2>
                <p className="text-xs sm:text-sm text-charcoal/70 leading-relaxed max-w-sm mx-auto">
                  As our valued customer, enjoy an extra <strong className="text-charcoal font-semibold">15% OFF</strong> on your first 3 orders across our entire collection.
                </p>
              </div>

              {/* Coupon Ticket Pass */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white/95 backdrop-blur-xs border border-dashed border-rose-petal/30 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blush/50 flex items-center justify-center text-rose-petal shrink-0 border border-rose-petal/10">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-widest block">
                      PROMO CODE
                    </span>
                    <span className="font-mono text-xl font-extrabold text-charcoal tracking-[0.15em]">
                      CHARM15
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  disabled={isCollecting}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold rounded-xl bg-charcoal hover:bg-charcoal/90 text-ivory transition-colors flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer disabled:opacity-70 disabled:cursor-wait"
                >
                  {isCollecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" /> Copied & Applied at Checkout!
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" /> Collect 15% Off
                    </>
                  )}
                </button>
              </div>

              {/* Footer Action */}
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-block text-xs font-medium text-muted-foreground hover:text-charcoal underline underline-offset-4 transition-colors cursor-pointer"
              >
                Continue to Store
              </button>
            </div>
          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={config.imageUrl}
            alt={config.alt}
            className="w-full h-auto rounded-xl"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
