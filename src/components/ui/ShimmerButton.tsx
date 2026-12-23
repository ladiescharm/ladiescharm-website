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
      <button
        style={
          {
            "--spread": "90deg",
            "--shimmer-color":
              shimmerColor ?? (secondary ? "var(--foreground)" : "var(--primary-foreground)"),
            "--shimmer-radius": borderRadius,
            "--speed": shimmerDuration,
            "--cut": shimmerSize,
            "--bg":
              background ?? (secondary ? "var(--secondary)" : "var(--primary)"),
          } as CSSProperties
        }
        className={cn(
          "group relative z-0 gap-2 flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap border [background:var(--bg)] [border-radius:var(--shimmer-radius)]",
          SIZES[size],
          secondary
            ? "text-secondary-foreground border-foreground/10"
            : "text-primary-foreground border-primary-foreground/20",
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
            "inset-0 absolute size-full",

            "rounded-2xl px-4 py-1.5 text-sm font-medium shadow-[inset_0_-8px_10px_color-mix(in_oklab,currentColor_12%,transparent)]",

            // transition
            "transform-gpu transition-all duration-300 ease-in-out",

            // on hover
            "group-hover:shadow-[inset_0_-6px_10px_color-mix(in_oklab,currentColor_25%,transparent)]",

            // on click
            "group-active:shadow-[inset_0_-10px_10px_color-mix(in_oklab,currentColor_25%,transparent)]",
          )}
        />

        {/* backdrop */}
        <div
          className={cn(
            "absolute -z-20 [background:var(--bg)] [border-radius:var(--shimmer-radius)] inset-(--cut)",
          )}
        />
      </button>
    );
  },
);

ShimmerButton.displayName = "ShimmerButton";

export { ShimmerButton };
