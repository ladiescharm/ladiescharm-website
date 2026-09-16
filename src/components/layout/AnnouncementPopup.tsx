"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnnouncementConfig } from "@/lib/announcement";
import { collectDiscountCode, getSignupDiscount } from "@/app/actions/coupons";
import { Tag, Check, Sparkles, UserPlus, Loader2 } from "lucide-react";
import type { User } from "@supabase/supabase-js";

// `user` is passed down from the server (RootLayout → Header), which already
// computes the real, non-anonymous user once per request — no client-side
// re-fetch needed here.
export function AnnouncementPopup({ config, user }: { config: AnnouncementConfig["popup"]; user: User | null }) {
  // Referral popup is opened via the hero CTA, which both sets `?r=c` (picked
  // up reactively through searchParams below) and fires `charm:open-referral`
  // for the already-`?r=c` case, where the identical-URL Link navigation is a
  // no-op and searchParams never changes.
  const [referralEvent, setReferralEvent] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isCollecting, setIsCollecting] = useState(false);
  const [signupDiscount, setSignupDiscount] = useState<{
    code: string;
    discountPercent: number;
    isActive: boolean;
  } | null>(null);
  // Session close flag (set in handleDismiss). The 12-hour window is persisted
  // to localStorage and read lazily here, same as MainPageNoticeBar.
  const [dismissed, setDismissed] = useState(false);
  const [storedDismissal] = useState(() => {
    try {
      const stored = localStorage.getItem("announcement_popup_dismissed");
      return !!stored && Date.now() - parseInt(stored, 10) < 12 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  const searchParams = useSearchParams();
  const isSignedUp = Boolean(user && !user.is_anonymous);
  const signupCode = signupDiscount?.code ?? null;
  const signupPercent = signupDiscount?.discountPercent ?? 15;

  // Load the DB-driven signup reward (code + percent) — replaces hardcoded CHARM15.
  useEffect(() => {
    getSignupDiscount()
      .then((sd) => {
        if (sd) setSignupDiscount(sd);
      })
      .catch(() => {});
  }, []);

  // Derived open state — no effect drives `open` directly.
  const isReferral = referralEvent || searchParams?.get("r") === "c";
  const onHomePage = typeof window !== "undefined" && ["/", "/shop"].includes(window.location.pathname);
  const open =
    !dismissed &&
    (isReferral || (config.enabled && imageLoaded && onHomePage && !storedDismissal));

  // Re-open the referral popup from the hero CTA even when the URL is already
  // `/?r=c` (event handler — allowed to set state).
  useEffect(() => {
    const onOpenReferral = () => {
      setReferralEvent(true);
      setDismissed(false);
    };
    window.addEventListener("charm:open-referral", onOpenReferral);
    return () => window.removeEventListener("charm:open-referral", onOpenReferral);
  }, []);

  // Preload the popup image; opening is derived from `imageLoaded`.
  useEffect(() => {
    if (!config.enabled || !config.imageUrl) return;
    const img = new window.Image();
    img.onload = () => setImageLoaded(true);
    img.src = config.imageUrl;
  }, [config.enabled, config.imageUrl]);

  const handleDismiss = () => {
    setDismissed(true);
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
      } catch {}
    }
  };

  const handleCopyCode = async () => {
    setIsCollecting(true);
    try {
      navigator.clipboard.writeText(signupCode!);
      localStorage.setItem("applied_promo_code", signupCode!);
      // Persist the collection to the user's account so it shows on the profile.
      await collectDiscountCode(signupCode!);
      setCopied(true);
      setTimeout(() => handleDismiss(), 1200);
    } catch {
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
        closeButtonClassName="text-background/90 text-foreground hover:bg-background shadow-md rounded-full"
        className={
          isReferral
            ? "max-w-lg sm:max-w-xl p-0 overflow-hidden bg-transparent border-0 ring-0"
            : "max-w-lg sm:max-w-xl p-0 overflow-hidden bg-transparent ring-0"
        }
      >
        <DialogTitle className="sr-only">
          {isReferral ? "Thanks for Visiting Us!" : config.alt}
        </DialogTitle>

        {isReferral && !isSignedUp ? (
          <div className="relative overflow-hidden bg-background p-6 sm:p-8 text-center rounded-2xl border border-border shadow-2xl text-foreground">
            {/* Top Metallic Glow Accent */}
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-secondary/40 blur-2xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Category Badge */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-semibold uppercase tracking-[0.2em] mx-auto">
                <Sparkles className="w-3 h-3 text-primary" />
                <span>Exclusive Welcome Gift</span>
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                  Get {signupPercent}% Off
                </h2>
                <p className="text-xs sm:text-sm text-foreground/70 leading-relaxed max-w-sm mx-auto">
                  Sign up for a free account and unlock an extra{" "}
<strong className="text-foreground font-semibold">{signupPercent}% OFF</strong> on your first 3 orders across our entire collection.
                </p>
              </div>

              {/* Coupon Ticket Pass */}
              <div className="p-4 sm:p-5 rounded-2xl bg-card sm:bg-card/95 sm:backdrop-blur-xs border border-dashed border-primary/30 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center text-primary shrink-0 border border-primary/10">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-widest block">
                      PROMO CODE
                    </span>
                    <span className="font-mono text-xl font-extrabold text-foreground tracking-[0.15em]">
                      {signupCode}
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
                className="inline-block text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer"
              >
                Continue to Store
              </button>
            </div>
          </div>
        ) : isReferral && isSignedUp ? (
          <div className="relative overflow-hidden bg-background p-6 sm:p-8 text-center rounded-2xl border border-border shadow-2xl text-foreground">
            {/* Top Metallic Glow Accent */}
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-secondary/40 blur-2xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Category Badge */}
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-semibold uppercase tracking-[0.2em] mx-auto">
                <Sparkles className="w-3 h-3 text-primary" />
                <span>Exclusive Welcome Gift</span>
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                  Thank You For Visiting Us
                </h2>
                <p className="text-xs sm:text-sm text-foreground/70 leading-relaxed max-w-sm mx-auto">
                  As our valued customer, enjoy an extra <strong className="text-foreground font-semibold">{signupPercent}% OFF</strong> on your first 3 orders across our entire collection.
                </p>
              </div>

              {/* Coupon Ticket Pass */}
              <div className="p-4 sm:p-5 rounded-2xl bg-card sm:bg-card/95 sm:backdrop-blur-xs border border-dashed border-primary/30 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center text-primary shrink-0 border border-primary/10">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-widest block">
                      PROMO CODE
                    </span>
                    <span className="font-mono text-xl font-extrabold text-foreground tracking-[0.15em]">
                      {signupCode}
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
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> 
                    </>
                  ) : copied ? (
                    <>
                      <Check className="w-4 h-4 text-success" />
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                    </>
                  )}
                  {isCollecting ? (
                    `Collect ${signupPercent}% Off`
                  ) : copied ? (
                    "Applied at Checkout!"
                  ) : (
                    `Collect ${signupPercent}% Off`
                  )}
                </button>
              </div>

              {/* Footer Action */}
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-block text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer"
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
