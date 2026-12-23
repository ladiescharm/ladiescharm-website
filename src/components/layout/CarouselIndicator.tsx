"use client";

import type { CSSProperties } from "react";

const NUMBER_W = 20;
const GAP = 10;
const DASH_W = 36;
const DASH_X = NUMBER_W + GAP;
const WRAP_OFFSET = 16;

// Total duration of the hero-number-wrap keyframe animation in globals.css.
// Must stay in sync with the literal "640ms" baked into the animate-[...]
// class name further down — Tailwind's class scanner reads that string
// statically. Exported so the parent's goTo() can time its setTimeout to match
// exactly.
export const WRAP_MS = 640;

// One trailing slot per remaining slide, laid out after the dash. Slot 0 is
// always the active number (left edge, before the dash); slots 1..total-1
// sit evenly spaced past the dash.
function buildSlotX(total: number) {
  const rest = Array.from(
    { length: Math.max(total - 1, 0) },
    (_, k) => DASH_X + DASH_W + GAP + k * (NUMBER_W + GAP)
  );
  return [0, ...rest];
}

type CarouselIndicatorProps = {
  /** Total number of slides. */
  total: number;
  /** Index of the currently active slide. */
  active: number;
  /** Index of the slide currently mid-wrap, or null when idle. */
  wrap: number | null;
  /** Called with the slide index when a number is clicked. */
  onSelect: (index: number) => void;
  /** How long the progress dash takes to fill — should match the autoplay interval. */
  autoplayMs: number;
};

export function CarouselIndicator({
  total,
  active,
  wrap,
  onSelect,
  autoplayMs,
}: CarouselIndicatorProps) {
  const slotX = buildSlotX(total);
  const lastSlot = slotX[slotX.length - 1];
  const indicatorW = lastSlot + NUMBER_W;

  return (
    <div className="flex justify-center lg:justify-start text-xs">
      <div className="relative" style={{ width: indicatorW, height: 16 }}>
        <span
          className="absolute top-1/2 -translate-y-1/2 h-px bg-foreground/15 overflow-hidden"
          style={{ left: DASH_X, width: DASH_W }}
        >
          <span
            key={active}
            className="absolute inset-0 origin-left bg-foreground/60"
            style={{
              animation: `hero-progress-fill ${autoplayMs}ms linear forwards`,
            }}
          />
        </span>

        {Array.from({ length: total }, (_, i) => {
          const normalPos = (i - active + total) % total;
          const isWrapping = wrap === i;

          if (isWrapping) {
            // left-0 is static and shared with the settled branch below —
            // position lives entirely in `transform` on both sides of the
            // handoff so the values match exactly when the animation ends
            // and this button flips over to the settled branch.
            return (
              <button
                key={i}
                type="button"
                onClick={() => onSelect(i)}
                aria-label={`Show slide ${i + 1}`}
                aria-current={i === active}
                className="absolute top-1/2 left-0 text-center text-foreground/25 hover:text-foreground/50 animate-[hero-number-wrap_640ms_linear_forwards]"
                style={
                  {
                    width: NUMBER_W,
                    "--wrap-end": `${lastSlot}px`,
                    "--wrap-offset": `${WRAP_OFFSET}px`,
                  } as CSSProperties
                }
              >
                {String(i + 1).padStart(2, "0")}
              </button>
            );
          }

          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`Show slide ${i + 1}`}
              aria-current={i === active}
              className={
                "absolute top-1/2 left-0 text-center " +
                (normalPos === 0
                  ? "text-foreground font-medium"
                  : "text-foreground/25 hover:text-foreground/50")
              }
              style={{
                opacity: 1,
                width: NUMBER_W,
                transform: `translate(${slotX[normalPos]}px, -50%)`,
                // color is listed explicitly (not just "transition-all") so the
                // active/inactive swap and the hover state both ease smoothly.
                transition:
                  "transform 500ms ease-in-out, opacity 500ms ease-in-out, color 300ms ease-in-out",
              }}
            >
              {String(i + 1).padStart(2, "0")}
            </button>
          );
        })}
      </div>
    </div>
  );
}
