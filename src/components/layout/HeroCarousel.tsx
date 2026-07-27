"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";

type HeroSlide = {
  eyebrow: string;
  headingLine1: string;
  headingLine2: string;
  ctaLabel: string;
  ctaHref: string;
  mainImage: string;
  mainPosition: string;
  detailImage: string;
  detailPosition: string;
  mainAlt: string;
  detailAlt: string;
};

const UNSPLASH = (id: string, w: number) =>
  `https://images.unsplash.com/${id}?q=80&w=${w}&auto=format&fit=crop`;

const AUTOPLAY_MS = 5000;

const NUMBER_W = 20;
const GAP = 10;
const DASH_W = 36;
const DASH_X = NUMBER_W + GAP;
const SLOT_X = [0, DASH_X + DASH_W + GAP, DASH_X + DASH_W + GAP + NUMBER_W + GAP];
const INDICATOR_W = SLOT_X[2] + NUMBER_W;

const WRAP_OFFSET = 16;
const EXIT_MS = 320;
const ENTER_MS = 320;

const slides: HeroSlide[] = [
  {
    eyebrow: "Finest Jewelry",
    headingLine1: "Elegant Jewelry",
    headingLine2: "Collections",
    ctaLabel: "Shop Now",
    ctaHref: "/category/all",
    mainImage: UNSPLASH("photo-1585960622850-ed33c41d6418", 1400),
    mainPosition: "center",
    detailImage: UNSPLASH("photo-1741071520895-47d81779c11e", 900),
    detailPosition: "center",
    mainAlt: "Woman wearing a delicate gold necklace over a white blazer",
    detailAlt: "Gold bracelets stacked on a woman's wrist",
  },
  {
    eyebrow: "New Season",
    headingLine1: "Timeless Necklaces",
    headingLine2: "& Earrings",
    ctaLabel: "Shop Jewelry",
    ctaHref: "/category/jewelry",
    mainImage: UNSPLASH("photo-1592317295760-5c1f677dfc78", 1400),
    mainPosition: "center",
    detailImage: UNSPLASH("photo-1606760227091-3dd870d97f1d", 900),
    detailPosition: "center",
    mainAlt: "Woman wearing layered gold pendant necklaces",
    detailAlt: "Gold and silver beaded necklace laid flat",
  },
  {
    eyebrow: "Handcrafted Luxury",
    headingLine1: "Statement Earrings",
    headingLine2: "& Rings",
    ctaLabel: "Shop Jewelry",
    ctaHref: "/category/jewelry",
    mainImage: UNSPLASH("photo-1694062045776-f48d9b6de57e", 1400),
    mainPosition: "center",
    detailImage: UNSPLASH("photo-1592317295760-5c1f677dfc78", 900),
    detailPosition: "center",
    mainAlt: "Woman wearing a gold necklace and matching earrings",
    detailAlt: "Gold ring set with a green gemstone",
  },
];

type WrapStage = "exit" | "enter" | "settle";
type WrapState = { index: number; stage: WrapStage } | null;

export function HeroCarousel() {
  const [active, setActive] = useState(0);
  const [wrap, setWrap] = useState<WrapState>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const frames = useRef<number[]>([]);

  const clearPending = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    frames.current.forEach(cancelAnimationFrame);
    frames.current = [];
  }, []);

  const goTo = useCallback(
    (rawIndex: number) => {
      const total = slides.length;
      setActive((prev) => {
        const target = ((rawIndex % total) + total) % total;
        if (target === prev) return prev;

        clearPending();
        const isForwardStep = target === (prev + 1) % total;

        if (isForwardStep) {
          setWrap({ index: prev, stage: "exit" });
          timers.current.push(
            setTimeout(() => {
              setWrap({ index: prev, stage: "enter" });
              frames.current.push(
                requestAnimationFrame(() => {
                  frames.current.push(
                    requestAnimationFrame(() => {
                      setWrap({ index: prev, stage: "settle" });
                    })
                  );
                })
              );
              timers.current.push(
                setTimeout(() => setWrap(null), ENTER_MS + 40)
              );
            }, EXIT_MS)
          );
        } else {
          setWrap(null);
        }

        return target;
      });
    },
    [clearPending]
  );

  useEffect(() => {
    const id = setInterval(() => {
      goTo((active + 1) % slides.length);
    }, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [active, goTo]);

  useEffect(() => clearPending, [clearPending]);

  return (
    <section className="relative overflow-hidden bg-ivory">
      <style jsx global>{`
        @keyframes hero-progress-fill {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
      `}</style>

      <div className="mx-auto px-3 sm:px-5 lg:px-12">
        {/* Fixed desktop grid row height and explicit 12-column grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 lg:row-span-1 min-[112rem]:h-240 2xl:h-200 xl:h-180 lg:h-140 gap-4 items-center relative">
          
          {/* 1. TEXT CONTENT (Cols 1 to 5, Row 1, higher z-index) */}
          <div className="relative z-20 w-full lg:col-span-5 lg:col-start-1 lg:row-start-1 flex flex-col justify-center text-center lg:text-left py-10 lg:py-0">
            <div className="relative min-h-65 sm:min-h-75 lg:min-h-80">
              {slides.map((slide, i) => (
                <div
                  key={i}
                  className={
                    i === active
                      ? "relative opacity-100 transition-opacity duration-700 ease-in-out"
                      : "absolute inset-0 opacity-0 pointer-events-none transition-opacity duration-700 ease-in-out"
                  }
                >
                  <p className="mb-5 text-xs font-medium tracking-[0.3em] uppercase text-charcoal/50">
                    {slide.eyebrow}
                  </p>
                  <h1 className="font-heading text-5xl sm:text-6xl lg:text-[4.25rem] font-normal text-charcoal leading-[1.05] tracking-tight italic">
                    {slide.headingLine1}
                    <br />
                    {slide.headingLine2}
                  </h1>
                  <div className="mt-10 flex justify-center lg:justify-start">
                    <Link
                      href={slide.ctaHref}
                      className="inline-flex items-center justify-center px-10 py-4 border border-charcoal text-charcoal text-xs font-medium tracking-[0.2em] uppercase hover:bg-charcoal hover:text-ivory transition-colors duration-300 bg-ivory/80 backdrop-blur-xs lg:bg-transparent"
                    >
                      {slide.ctaLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Indicator */}
            <div className="mt-10 lg:mt-16 flex justify-center lg:justify-start text-xs">
              <div className="relative" style={{ width: INDICATOR_W, height: 16 }}>
                <span
                  className="absolute top-1/2 -translate-y-1/2 h-px bg-charcoal/15 overflow-hidden"
                  style={{ left: DASH_X, width: DASH_W }}
                >
                  <span
                    key={active}
                    className="absolute inset-0 origin-left bg-charcoal/60 animate-[hero-progress-fill_5000ms_linear_forwards]"
                  />
                </span>

                {slides.map((_, i) => {
                  const total = slides.length;
                  const normalPos = (i - active + total) % total;
                  const isWrapping = wrap?.index === i;

                  let left = SLOT_X[normalPos];
                  let opacity = 1;
                  let nudge = 0;
                  let transition = "left 500ms ease-in-out, opacity 500ms ease-in-out, transform 500ms ease-in-out";

                  if (isWrapping && wrap) {
                    if (wrap.stage === "exit") {
                      left = SLOT_X[0];
                      opacity = 0;
                      nudge = -WRAP_OFFSET;
                      transition = `opacity ${EXIT_MS}ms ease-in, transform ${EXIT_MS}ms ease-in`;
                    } else if (wrap.stage === "enter") {
                      left = SLOT_X[2];
                      opacity = 0;
                      nudge = WRAP_OFFSET;
                      transition = "none";
                    } else {
                      left = SLOT_X[2];
                      opacity = 1;
                      nudge = 0;
                      transition = `opacity ${ENTER_MS}ms ease-out, transform ${ENTER_MS}ms ease-out`;
                    }
                  }

                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => goTo(i)}
                      aria-label={`Show slide ${i + 1}`}
                      aria-current={i === active}
                      className={
                        "absolute top-1/2 duration-300 transition-all " +
                        (normalPos === 0
                          ? "text-charcoal font-medium"
                          : "text-charcoal/25 hover:text-charcoal/50")
                      }
                      style={{
                        left,
                        opacity,
                        transform: `translate(${nudge}px, -50%)`,
                      }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. MAIN CENTER IMAGE (Cols 4 to 9, Row 1, centered background layer) */}
          <div className="relative z-10 w-full h-95 sm:h-120 lg:h-full lg:col-span-6 lg:col-start-4 lg:row-start-1 overflow-hidden">
            {slides.map((slide, i) => (
              <Image
                key={i}
                src={slide.mainImage}
                alt={slide.mainAlt}
                fill
                priority={i === 0}
                sizes="(min-width: 1024px) 50vw, 100vw"
                style={{ objectPosition: slide.mainPosition }}
                className={`object-cover transition-opacity duration-700 ease-in-out ${
                  i === active ? "opacity-100" : "opacity-0"
                }`}
              />
            ))}
            {/* Soft gradient scrim where text overlays the image */}
            <div className="hidden lg:block absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-ivory/80 via-ivory/30 to-transparent pointer-events-none" />
          </div>

          {/* 3. DETAIL RIGHT IMAGE (Cols 10 to 12, Row 1) */}
          <div className="relative z-10 hidden lg:block lg:col-span-3 lg:col-start-10 lg:row-start-1 h-[85%] w-full overflow-hidden justify-self-end">
            {slides.map((slide, i) => (
              <Image
                key={i}
                src={slide.detailImage}
                alt={slide.detailAlt}
                fill
                sizes="(min-width: 1024px) 25vw, 30vw"
                style={{ objectPosition: slide.detailPosition }}
                className={`object-cover transition-opacity duration-700 ease-in-out ${
                  i === active ? "opacity-100" : "opacity-0"
                }`}
              />
            ))}
          </div>

        </div>
      </div>
    </section>
  );
}