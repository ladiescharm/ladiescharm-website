"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnnouncementConfig } from "@/lib/announcement";
import { lookupDiscountCode, getReferralLinkConfig, resolveReferralConfig } from "@/app/actions/coupons";
import { Tag, Check, Sparkles, Copy, Percent, Truck } from "lucide-react";
import type { User } from "@supabase/supabase-js";

interface LookupResult {
  code: string | null;
  type: "promo" | "signup" | "store_sale" | "shipping";
  discountType: string;
  discountValue: number | null;
  discountPercent: number | null;
  minOrderValue: number | null;
  endDate: string | null;
  saleName?: string;
}

export function AnnouncementPopup({ config, user }: { config: AnnouncementConfig["popup"]; user: User | null }) {
  const [referralEvent, setReferralEvent] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lookupData, setLookupData] = useState<LookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [referralConfig, setReferralConfig] = useState<{ type: string; code: string | null } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [storedDismissal] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const stored = localStorage.getItem("announcement_popup_dismissed");
      return !!stored && Date.now() - parseInt(stored, 10) < 12 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  const searchParams = useSearchParams();

  const codeParam = searchParams?.get("coupon");
  const isReferral = referralEvent || searchParams?.get("r") === "c";

  // For ?coupon=XXX, look up directly
  useEffect(() => {
    if (!codeParam) { setLookupData(null); return; }
    setLookupLoading(true);
    lookupDiscountCode(codeParam)
      .then((data) => setLookupData(data))
      .catch(() => setLookupData(null))
      .finally(() => setLookupLoading(false));
  }, [codeParam]);

  // For ?r=c, fetch the admin-configured referral config (what discount to show)
  useEffect(() => {
    if (!isReferral || codeParam) return;
    getReferralLinkConfig()
      .then((cfg) => setReferralConfig(cfg))
      .catch(() => setReferralConfig(null));
  }, [isReferral, codeParam]);

  // Once we have the referral config, resolve it into the actual discount to show
  useEffect(() => {
    if (!isReferral || !referralConfig || codeParam) return;
    setLookupLoading(true);
    resolveReferralConfig(referralConfig)
      .then((data) => setLookupData(data))
      .catch(() => setLookupData(null))
      .finally(() => setLookupLoading(false));
  }, [isReferral, referralConfig, codeParam]);

  // Fetch the admin-configured referral link config when ?r=c or event fires
  useEffect(() => {
    if (!isReferral || codeParam) return;
    getReferralLinkConfig()
      .then((cfg) => { if (cfg) setReferralConfig(cfg); })
      .catch(() => {});
  }, [isReferral, codeParam]);

  const isCodePopup = Boolean(codeParam) || (isReferral && Boolean(referralConfig));
  const onHomePage = typeof window !== "undefined" && ["/", "/shop"].includes(window.location.pathname);
  const open =
    !dismissed &&
    (isCodePopup || (config.enabled && imageLoaded && onHomePage && !storedDismissal));

  useEffect(() => {
    const onOpenReferral = () => {
      setReferralEvent(true);
      setDismissed(false);
    };
    window.addEventListener("charm:open-referral", onOpenReferral);
    return () => window.removeEventListener("charm:open-referral", onOpenReferral);
  }, []);

  useEffect(() => {
    if (!config.enabled || !config.imageUrl) return;
    const img = new window.Image();
    img.onload = () => setImageLoaded(true);
    img.src = config.imageUrl;
  }, [config.enabled, config.imageUrl]);

  const handleDismiss = () => {
    setDismissed(true);
    const url = new URL(window.location.href);
    const rParam = url.searchParams.get("r");
    if (rParam === "c") {
      url.searchParams.delete("r");
      window.history.replaceState(null, "", url.toString());
    } else if (url.searchParams.has("coupon")) {
      url.searchParams.delete("coupon");
      window.history.replaceState(null, "", url.toString());
    } else {
      try {
        localStorage.setItem("announcement_popup_dismissed", String(Date.now()));
      } catch {}
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      navigator.clipboard.writeText(code);
      localStorage.setItem("applied_promo_code", code);
      setCopied(true);
    } catch {
      handleDismiss();
    }
  };

  if (!open) return null;

  // ── Code popup (?code=XXX) ────────────────────────────────────────────────
  if (isCodePopup) {
    return (
      <Dialog open={open} onOpenChange={handleDismiss}>
        <DialogContent
          showCloseButton
          closeButtonClassName="text-background/90 text-foreground hover:bg-background shadow-md rounded-full"
          className="max-w-lg sm:max-w-xl p-0 overflow-hidden bg-transparent border-0 ring-0"
        >
          <DialogTitle className="sr-only">
            {lookupData ? `${lookupData.code} — Discount Code` : "Discount Code"}
          </DialogTitle>

          <div className="relative overflow-hidden bg-background p-6 sm:p-8 text-center rounded-2xl border border-border shadow-2xl text-foreground">
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-secondary/40 blur-2xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {lookupLoading ? (
                <p className="text-sm text-muted-foreground py-8">Looking up code…</p>
              ) : lookupData ? (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-semibold uppercase tracking-[0.2em] mx-auto">
                    <Tag className="w-3 h-3 text-primary" />
                    <span>
                      {lookupData.type === "signup" ? "Signup Reward" :
                       lookupData.type === "store_sale" ? lookupData.saleName ?? "Store-Wide Sale" :
                       lookupData.type === "shipping" ? "Shipping Discount" :
                       "Promo Code"}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="font-heading text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                      {lookupData.discountPercent
                        ? `${lookupData.discountPercent}% Off`
                        : lookupData.discountType === "free_shipping"
                          ? "Free Shipping"
                          : `Rs. ${lookupData.discountValue} Off`}
                    </h2>
                    <p className="text-xs sm:text-sm text-foreground/70 leading-relaxed max-w-sm mx-auto">
                      {lookupData.type === "signup"
                        ? "Your exclusive signup reward — use it at checkout."
                        : lookupData.type === "store_sale"
                          ? "This sale is automatically applied to all products."
                          : lookupData.type === "shipping"
                            ? "Free or discounted shipping based on your cart total."
                            : lookupData.discountType === "free_shipping"
                              ? "Enter this code at checkout for free shipping."
                              : "Enter this code at checkout to claim your discount."}
                      {lookupData.minOrderValue && (
                        <> Min order: Rs. {lookupData.minOrderValue.toLocaleString()}.</>
                      )}
                    </p>
                  </div>

                  <div className="p-4 sm:p-5 rounded-2xl bg-card sm:bg-card/95 sm:backdrop-blur-xs border border-dashed border-primary/30 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center text-primary shrink-0 border border-primary/10">
                        {lookupData.type === "shipping" ? (
                          <Truck className="w-5 h-5" />
                        ) : lookupData.type === "store_sale" ? (
                          <Percent className="w-5 h-5" />
                        ) : lookupData.type === "signup" ? (
                          <Sparkles className="w-5 h-5" />
                        ) : (
                          <Tag className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-widest block">
                          {lookupData.type === "signup" ? "REWARD CODE" :
                           lookupData.type === "store_sale" ? "STORE SALE" :
                           lookupData.type === "shipping" ? "SHIPPING DISCOUNT" :
                           "PROMO CODE"}
                        </span>
                        {lookupData.code ? (
                          <span className="font-mono text-xl font-extrabold text-foreground tracking-[0.15em]">
                            {lookupData.code}
                          </span>
                        ) : (
                          <span className="font-mono text-xl font-extrabold text-foreground tracking-[0.15em]">
                            {lookupData.discountPercent ? `${lookupData.discountPercent}% OFF` : "AUTO"}
                          </span>
                        )}
                      </div>
                    </div>

                    {lookupData.code ? (
                      <button
                        type="button"
                        onClick={() => handleCopyCode(lookupData.code!)}
                        className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold rounded-xl bg-foreground hover:bg-foreground/90 text-background transition-colors flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
                      >
                        {copied ? (
                          <><Check className="w-4 h-4 text-success" /> Copied!</>
                        ) : (
                          <><Copy className="w-4 h-4" /> Copy Code</>
                        )}
                      </button>
                    ) : (
                      <span className="text-[10px] text-muted-foreground italic">
                        {lookupData.type === "store_sale" ? "Applied at checkout" : "Auto-applied on eligible orders"}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="inline-block text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Continue to Store
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground py-4">
                    Code <span className="font-mono font-semibold">{codeParam}</span> not found or expired.
                  </p>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="inline-block text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Continue to Store
                  </button>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // ── Normal announcement (auto-popup on homepage) ─────────────────────────
  return (
    <Dialog open={open} onOpenChange={handleDismiss}>
      <DialogContent
        showCloseButton
        closeButtonClassName="text-background/90 text-foreground hover:bg-background shadow-md rounded-full"
        className="max-w-lg sm:max-w-xl p-0 overflow-hidden bg-transparent ring-0"
      >
        <DialogTitle className="sr-only">{config.alt}</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={config.imageUrl}
          alt={config.alt}
          className="w-full h-auto rounded-xl"
        />
      </DialogContent>
    </Dialog>
  );
}
