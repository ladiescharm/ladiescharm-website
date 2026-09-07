"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { ZONE_LABELS, type ShippingCostBreakdown } from "@/lib/shipping";

interface ShippingBreakdownInfoProps {
  breakdown: ShippingCostBreakdown;
}

/**
 * The checkout summary intentionally shows only the final shipping total —
 * no zone, weight, or other detail that hints at "same city" pricing. This
 * button/popover is where that full breakdown lives instead, opened
 * on-demand. Click-outside-to-close mirrors the pattern already used for
 * the product image lightbox elsewhere in the app, so no new popover
 * dependency is needed.
 */
export function ShippingBreakdownInfo({ breakdown }: ShippingBreakdownInfoProps) {
  const [open, setOpen] = useState(false);

  const rows: { label: string; value: string }[] = [
    // { label: "Zone", value: ZONE_LABELS[breakdown.zone] },
    // { label: "Cart weight", value: `${breakdown.weightKg.toFixed(2)}kg` },
    { label: "Base rate", value: formatPrice(breakdown.baseRate) },
    { label: `Fuel surcharge (${(breakdown.fuelSurchargeRate * 100).toFixed(0)}%)`, value: formatPrice(breakdown.fuelSurcharge) },
    ...(breakdown.packagingCost > 0 ? [{ label: "Packaging", value: formatPrice(breakdown.packagingCost) }] : []),
    ...(breakdown.taxRate > 0 ? [{ label: `Tax (${(breakdown.taxRate * 100).toFixed(0)}%)`, value: formatPrice(breakdown.salesTax) }] : []),
    ...(breakdown.discountAmount > 0 ? [{ label: `Discount (${(breakdown.discountRate * 100).toFixed(0)}% off)`, value: `− ${formatPrice(breakdown.discountAmount)}` }] : []),
  ];

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-muted-foreground hover:text-primary transition-colors"
        aria-label="View shipping cost breakdown"
        aria-expanded={open}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <>
          {/* Transparent full-viewport backdrop — click anywhere outside
              the popover to dismiss it. */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute z-50 right-0 top-full mt-2 w-60 rounded-xl border border-border/50 bg-card p-3.5 shadow-lg text-xs">
            <p className="font-semibold text-foreground mb-2.5">
              Shipping breakdown
            </p>
            <div className="space-y-1.5">
              {rows.map((row) => (
                <div key={row.label} className="flex justify-between gap-3">
                  <span className="text-muted-foreground whitespace-nowrap">
                    {row.label}
                  </span>
                  <span className="text-foreground font-medium whitespace-nowrap">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </span>
  );
}
