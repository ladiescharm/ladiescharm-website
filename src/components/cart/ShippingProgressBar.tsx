"use client";

import { Truck, CheckCircle2 } from "lucide-react";
import { cn } from "cn";
import { formatPrice } from "@/lib/utils";

export interface ShippingThresholds {
  freeShippingThreshold: number;
  discountShippingThreshold: number;
}

interface ShippingProgressBarProps {
  subtotal: number;
  freeThreshold: number;
  discountThreshold: number;
  compact?: boolean;
  className?: string;
}

export function ShippingProgressBar({
  subtotal,
  freeThreshold,
  discountThreshold,
  compact = false,
  className,
}: ShippingProgressBarProps) {
  if (!(freeThreshold > 0)) return null;

  const hasDiscountTier =
    discountThreshold > 0 && discountThreshold < freeThreshold;
  const freeUnlocked = subtotal >= freeThreshold;
  const discountUnlocked = hasDiscountTier && subtotal >= discountThreshold;
  const progressPct = Math.min(100, Math.max(0, (subtotal / freeThreshold) * 100));
  const discountMarkerPct = hasDiscountTier
    ? (discountThreshold / freeThreshold) * 100
    : null;

  return (
    <div
      className={cn(
        "rounded-xl border",
        freeUnlocked
          ? "border-success-border bg-success-soft/60"
          : "border-border/60 bg-secondary/40",
        compact ? "p-2.5 space-y-1.5" : "p-3.5 space-y-2",
        className
      )}
    >
      <div className="flex items-start gap-2 text-xs leading-snug">
        {freeUnlocked ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-success mt-0.5" />
        ) : (
          <Truck className="w-4 h-4 shrink-0 text-primary mt-0.5" />
        )}
        <p className={cn("font-medium", freeUnlocked ? "text-success" : "text-foreground")}>
          {freeUnlocked ? (
            "You've unlocked FREE nationwide delivery!"
          ) : discountUnlocked ? (
            <>
              50% off delivery unlocked! Add{" "}
              <span className="font-semibold text-primary">
                {formatPrice(freeThreshold - subtotal)}
              </span>{" "}
              more for FREE delivery
            </>
          ) : hasDiscountTier ? (
            <>
              Add{" "}
              <span className="font-semibold text-primary">
                {formatPrice(discountThreshold - subtotal)}
              </span>{" "}
              for 50% off delivery ·{" "}
              <span className="font-semibold text-primary">
                {formatPrice(freeThreshold - subtotal)}
              </span>{" "}
              for FREE delivery
            </>
          ) : (
            <>
              Add{" "}
              <span className="font-semibold text-primary">
                {formatPrice(freeThreshold - subtotal)}
              </span>{" "}
              more for FREE delivery
            </>
          )}
        </p>
      </div>

      <div className="relative h-1.5 w-full rounded-full bg-border/70 overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            freeUnlocked ? "bg-success" : "bg-primary"
          )}
          style={{ width: `${progressPct}%` }}
        />
        {discountMarkerPct !== null && !freeUnlocked && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-background/80"
            style={{ left: `${discountMarkerPct}%` }}
          />
        )}
      </div>
    </div>
  );
}
