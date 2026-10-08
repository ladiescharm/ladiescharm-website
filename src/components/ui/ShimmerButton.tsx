import React, { CSSProperties } from "react";

import { cn } from "cn";

export interface ShimmerButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary";
  size?: "sm" | "default" | "lg";
  shimmerColor?: string;
  shimmerSize?: string;
  borderRadius?: string;
  shimmerDuration?: string;
  background?: string;
  className?: string;
  children?: React.ReactNode;
}

const SIZES = {
  sm: "px-4 py-2 text-sm",
  default: "px-6 py-3",
  lg: "px-3 py-2 text-sm sm:px-9 sm:py-4 sm:text-base",
} as const;

const SHIMMER_CSS = `
@keyframes shimmer-slide {
  to { transform: translate(calc(100cqw - 100%), 0); }
}
@keyframes spin-around {
  0% { transform: translateZ(0) rotate(0); }
  15%, 35% { transform: translateZ(0) rotate(90deg); }
  65%, 85% { transform: translateZ(0) rotate(270deg); }
  100% { transform: translateZ(0) rotate(360deg); }
}`;

const ShimmerButton = React.forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  (
    {
      variant = "default",
      size = "default",
      shimmerColor,
      shimmerSize = "0.05em",
      shimmerDuration = "3s",
      borderRadius = "100px",
      background,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const secondary = variant === "secondary";
    return (
      <>
        <style href="shimmer-button" precedence="high">
          {SHIMMER_CSS}
        </style>
        <button
          style={
            {
              "--spread": "90deg",
              "--shimmer-color":
                shimmerColor ?? (secondary ? "var(--foreground)" : "#ffffff"),
              "--radius": borderRadius,
              "--speed": shimmerDuration,
              "--cut": shimmerSize,
              "--bg":
                background ?? (secondary ? "var(--secondary)" : "var(--primary)"),
            } as CSSProperties
          }
          className={cn(
            "group relative z-0 gap-2 flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap border [background:var(--bg)] [border-radius:var(--radius)]",
            SIZES[size],
            secondary
              ? "text-secondary-foreground border-foreground/10"
              : "text-primary-foreground border-white/20",
            "transform-gpu transition-transform duration-300 ease-in-out active:translate-y-px",
            "disabled:cursor-not-allowed disabled:opacity-60",
            className,
          )}
          ref={ref}
          {...props}
        >
          {/* spark container */}
          <div
            className={cn(
              "-z-30 blur-[2px]",
              "absolute inset-0 overflow-visible @container-size",
              "group-disabled:invisible",
            )}
          >
            {/* spark */}
            <div
              className="absolute inset-0 h-[100cqh] aspect-[1] rounded-none [mask:none]"
              style={{
                animation:
                  "shimmer-slide var(--speed) ease-in-out infinite alternate",
              }}
            >
              {/* spark before */}
              <div
                className="absolute -inset-full w-auto rotate-0 [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))] [translate:0_0]"
                style={{
                  animation:
                    "spin-around calc(var(--speed) * 2) infinite linear",
                }}
              />
            </div>
          </div>
          {children}

        {/* Highlight */}
        <div
          className={cn(
            "insert-0 absolute size-full",

            "rounded-2xl px-4 py-1.5 text-sm font-medium shadow-[inset_0_-8px_10px_#ffffff1f]",

            // transition
            "transform-gpu transition-all duration-300 ease-in-out",

            // on hover
            "group-hover:shadow-[inset_0_-6px_10px_#ffffff3f]",

            // on click
            "group-active:shadow-[inset_0_-10px_10px_#ffffff3f]",
          )}
        />

        {/* backdrop */}
        <div
          className={cn(
            "absolute -z-20 [background:var(--bg)] [border-radius:var(--radius)] inset-(--cut)",
          )}
        />
        </button>
      </>
    );
  },
);

ShimmerButton.displayName = "ShimmerButton";

export { ShimmerButton };
