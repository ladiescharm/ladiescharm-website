"use client";

const NUMBER_W = 20;
const GAP = 10;
const DASH_W = 36;
const DASH_X = NUMBER_W + GAP;
const WRAP_OFFSET = 16;

// Total duration of the single hero-number-wrap keyframe animation below.
// Must stay in sync with the literal "640ms" baked into the animate-[...]
// class name further down — Tailwind's class scanner reads that string
// statically, so it can't pick up an interpolated ${WRAP_MS} there the way
// the <style jsx> block can. Exported so the parent's goTo() can time its
// setTimeout to match exactly.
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
      <style jsx global>{`
        @keyframes hero-progress-fill {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }

        /* One continuous motion for the outgoing indicator number: fades
           out while nudging left (0%–~50%, ease-in), jumps invisibly to
           just past the rightmost slot (the ~50% instant), then fades back
           in while settling leftward into that slot (~50%–100%, ease-out).
           Doing this as a single keyframe animation — rather than two
           JS-timed CSS transitions stitched together — means the browser
           owns the whole sequence atomically; there's no seam where the
           two halves could fall out of sync. */
        @keyframes hero-number-wrap {
          0% {
            opacity: 1;
            transform: translate(0px, -50%);
            animation-timing-function: ease-in;
          }
          49.9% {
            opacity: 0;
            transform: translate(-${WRAP_OFFSET}px, -50%);
          }
          50% {
            opacity: 0;
            transform: translate(${lastSlot + WRAP_OFFSET}px, -50%);
            animation-timing-function: ease-out;
          }
          100% {
            opacity: 1;
            transform: translate(${lastSlot}px, -50%);
          }
        }
      `}</style>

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
                style={{ width: NUMBER_W }}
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
