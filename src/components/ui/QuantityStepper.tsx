"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "cn";

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  /** Upper bound — the stock ceiling. Omit for no limit. */
  max?: number;
  /** sm: cart/admin rows · md: mobile product strip · lg: desktop product page */
  size?: "sm" | "md" | "lg";
  className?: string;
}

const BUTTON =
  "flex items-center justify-center rounded-full text-foreground hover:bg-card transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  className,
}: QuantityStepperProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center sm:gap-0.5 rounded-full border border-border bg-muted/40 p-0.5 w-fit shrink-0",
        className
      )}
    >
      <button
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className={cn(BUTTON, "w-6 h-6 sm:w-8 sm:h-8")}
        aria-label="Decrease quantity"
      >
        <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
      </button>
      <span className="text-center text-sm font-semibold tabular-nums w-7 sm:w-8">{value}</span>
      <button
        onClick={() => onChange(max === undefined ? value + 1 : Math.min(max, value + 1))}
        disabled={max !== undefined && value >= max}
        className={cn(BUTTON, "w-6 h-6 sm:w-8 sm:h-8")}
        aria-label="Increase quantity"
      >
        <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
      </button>
    </div>
  );
}
