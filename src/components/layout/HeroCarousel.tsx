"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { CarouselIndicator, WRAP_MS } from "./CarouselIndicator";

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
  /** Slide is never rendered (kept for later re-use, excluded from autoplay,
   *  image preload, and the indicator count). */
  hidden?: boolean;
  /** Store-wide sale slide — rendered only while a store-wide sale is live.
   *  Its countdown runs to the sale's `ends_at`. */
  isStoreSale?: boolean;
  /** Signup reward slide — rendered only while the signup discount is live
   *  (is_active on the signup reward row in discount_codes). */
  isSignup?: boolean;
};

const AUTOPLAY_MS = 5000;

const slides: HeroSlide[] = [
  // Store-wide sale slide — rendered only when a store-wide sale is active.
  // headingLine2/eyebrow update from the live sale; countdown runs to ends_at.
  {
    eyebrow: "Limited Time Sale",
    headingLine1: "Store-Wide",
    headingLine2: "",
    ctaLabel: "Shop the Sale",
    ctaHref: "/shop",
    mainImage: "/carousel/offer-2-main.jpg",
    mainPosition: "center",
    detailImage: "/carousel/offer-2-detail.jpg",
    detailPosition: "center",
    mainAlt: "Gold jewelry on sale at a warm neutral display",
    detailAlt: "Jewelry clearance sale",
    isStoreSale: true,
  },
  {
    // Signup reward slide — shown only while the signup discount is active
    // (is_active in the `sales` singleton). Copy reflects the DB values.
    eyebrow: "Welcome Offer",
    headingLine1: "15% Off",
    headingLine2: "First 3 Orders",
    ctaLabel: "Sign Up & Collect",
    ctaHref: "/register",
    mainImage: "/carousel/offer-1-main.png",
    mainPosition: "center",
    detailImage: "/carousel/offer-1-detail.png",
    detailPosition: "center",
    mainAlt: "Woman wearing a delicate gold necklace over a white blazer",
    detailAlt: "Close-up of gold jewelry",
    isSignup: true,
  },
  {
    eyebrow: "Finest Jewelry",
    headingLine1: "Elegant Jewelry",
    headingLine2: "Collections",
    ctaLabel: "Explore Collections",
    ctaHref: "/shop",
    mainImage: "/carousel/offer-2-main.jpg",
    mainPosition: "center",
    detailImage: "/carousel/offer-2-detail.jpg",
    detailPosition: "center",
    mainAlt: "Woman wearing a gold necklace against a warm neutral background",
    detailAlt: "Woman wearing gold jewelry with pearl accents",
  },
  {
    eyebrow: "Handcrafted Jewelry",
    headingLine1: "Exquisite Designs",
    headingLine2: "For Every Occasion",
    ctaLabel: "Discover Now",
    ctaHref: "/category/handmade",
    mainImage: '/carousel/handmade-1.jpg',
    mainPosition: "center",
    detailImage: '/carousel/handmade-2.jpg',
    detailPosition: "center",
    mainAlt: "Handcrafted beaded necklace",
    detailAlt: "Handmade jewelry detail",
  },
  {
    eyebrow: "Statement Pieces",
    headingLine1: "Bold Statement",
    headingLine2: "To Stand Out",
    ctaLabel: "Shop Jewelry",
    ctaHref: "/category/jewelry",
    mainImage: "/carousel/offer-4-main.jpg",
    mainPosition: "center",
    detailImage: "/carousel/offer-4-detail.jpg",
    detailPosition: "center",
    mainAlt: "Woman wearing elaborate jewelry with a headwrap",
    detailAlt: "Elegant evening jewelry",
  },
];

type WrapState = number | null;

export type SignupDiscountConfig = {
  code: string;
  discountPercent: number;
  isActive: boolean;
  maxUsesPerUser: number;
};

// Short boolean gate for the signup reward slide — visible while the signup
// discount is live on the signup reward row in discount_codes, hidden when it's off/ended.
export function isSignupDiscountLive(sd: SignupDiscountConfig | null): boolean {
  if (!sd) return false;
  if (!sd.isActive) return false;
  if (sd.discountPercent <= 0) return false;
  // ponytail: signup sales have no ends_at today (toggled off in admin).
  // Add an ends_at comparison here if dated signup promos ever get supported.
  return true;
}

export function HeroCarousel({
  isSignedUp = false,
  storeSale = null,
  signupDiscount = null,
}: {
  isSignedUp?: boolean;
  storeSale?: { name: string; discountPercent: number; endsAt: string } | null;
  signupDiscount?: SignupDiscountConfig | null;
}) {
  // Store-sale and signup slides participate only while their sale is live.
  const effectiveSlides = slides.filter(
    (s) =>
      !s.hidden &&
      (!s.isStoreSale || Boolean(storeSale)) &&
      (!s.isSignup || isSignupDiscountLive(signupDiscount))
  );

  const [active, setActive] = useState(0);
  const [wrap, setWrap] = useState<WrapState>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearPending = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const goTo = useCallback(
    (rawIndex: number) => {
      const total = effectiveSlides.length;
      setActive((prev) => {
        const target = ((rawIndex % total) + total) % total;
        if (target === prev) return prev;

        clearPending();
        const isForwardStep = target === (prev + 1) % total;

        if (isForwardStep) {
          setWrap(prev);
          timers.current.push(setTimeout(() => setWrap(null), WRAP_MS));
        } else {
          setWrap(null);
        }

        return target;
      });
    },
    [effectiveSlides.length, clearPending]
  );

  useEffect(() => {
    const id = setInterval(() => {
      goTo((active + 1) % effectiveSlides.length);
    }, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [active, goTo, effectiveSlides.length]);

  useEffect(() => clearPending, [clearPending]);

  const previousIndex = (active - 1 + effectiveSlides.length) % effectiveSlides.length;
  const preloadIndex = (active + 1) % effectiveSlides.length;
  const renderedIndexes = [previousIndex, active, preloadIndex];

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto px-3 sm:px-5 lg:px-12">
        {/* Fixed desktop grid row height and explicit 12-column grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 lg:row-span-1 min-[112rem]:h-240 2xl:h-200 xl:h-180 lg:h-140 gap-4 items-center relative pb-8 lg:pb-0">

          {/* 1. TEXT CONTENT */}
          <div className="relative z-20 w-full lg:col-span-5 lg:col-start-1 lg:row-start-1 flex flex-col justify-center text-center lg:text-left py-10 lg:py-0">
            <div className="relative min-h-65 sm:min-h-75 lg:min-h-80">
              {effectiveSlides.map((slide, i) => (
                <div
                  key={i}
                  className={
                    i === active
                      ? "relative opacity-100 transition-opacity duration-700 ease-in-out"
                      : "absolute inset-0 opacity-0 pointer-events-none transition-opacity duration-700 ease-in-out"
                  }
                >
                  <p className="mb-5 text-xs font-medium tracking-[0.3em] uppercase text-foreground/50">
                    {slide.isStoreSale ? (storeSale?.name || "Limited Time Sale") : slide.eyebrow}
                  </p>
                  <h1 className="font-heading text-5xl sm:text-6xl lg:text-[4.25rem] font-normal text-foreground leading-[1.05] tracking-tight italic">
                    {slide.isStoreSale
                      ? `${storeSale?.discountPercent ?? 0}% Off Everything`
                      : slide.isSignup
                        ? `${signupDiscount?.discountPercent ?? 15}% Off`
                        : slide.headingLine1}
                    <br />
                    {slide.isStoreSale ? "Store-Wide" : slide.headingLine2}
                  </h1>
                  {slide.isStoreSale && storeSale?.endsAt && (
                    <SaleCountdown endsAt={storeSale.endsAt} />
                  )}
                  <div className="mt-10 flex justify-center lg:justify-start">
                    <Link
                      href={isSignedUp && slide.ctaHref === "/register" ? "/?r=c" : slide.ctaHref}
                      onClick={() => {
                        if (isSignedUp && slide.ctaHref === "/register") {
                          window.dispatchEvent(new CustomEvent("charm:open-referral"));
                        }
                      }}
                      className="inline-flex items-center justify-center px-10 py-4 border border-foreground text-foreground text-xs font-medium tracking-[0.2em] uppercase hover:bg-charcoal hover:text-ivory transition-colors duration-300 bg-background sm:bg-background/80 sm:backdrop-blur-xs lg:bg-transparent"
                    >
                      {isSignedUp && slide.ctaHref === "/register"
                        ? `Get ${signupDiscount?.discountPercent ?? 15}% Off`
                        : slide.ctaLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Indicator */}
            <div className="mt-10 lg:mt-16">
              <CarouselIndicator
                total={effectiveSlides.length}
                active={active}
                wrap={wrap}
                onSelect={goTo}
                autoplayMs={AUTOPLAY_MS}
              />
            </div>
          </div>

          {/* WRAPPER: Flex row on mobile, "contents" (invisible wrapper) on desktop */}
          <div className="flex flex-row w-full gap-2 sm:gap-4 lg:contents">

            {/* 2. MAIN CENTER IMAGE (2/3 width on mobile, standard grid sizing on lg+) */}
            <div className="relative z-10 w-2/3 lg:w-full h-72 sm:h-120 lg:h-full lg:col-span-6 lg:col-start-4 lg:row-start-1 overflow-hidden">
              {renderedIndexes.map((i) => (
                <ProductImage
                  key={i}
                  src={effectiveSlides[i].mainImage}
                  alt={effectiveSlides[i].mainAlt}
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 50vw, 66vw"
                  style={{ objectPosition: effectiveSlides[i].mainPosition }}
                  className={`object-cover transition-opacity duration-700 ease-in-out ${i === active ? "opacity-100" : "opacity-0"
                    }`}
                />
              ))}
              {/* Soft gradient scrim where text overlays the image */}
              <div className="hidden lg:block absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-background/80 via-background/30 to-transparent pointer-events-none" />
            </div>

            {/* 3. DETAIL IMAGE (1/3 width on mobile, standard grid sizing on lg+) */}
            <div className="relative z-10 w-1/3 lg:w-full h-72 sm:h-120 lg:h-[85%] lg:col-span-3 lg:col-start-10 lg:row-start-1 overflow-hidden lg:justify-self-end">
              {renderedIndexes.map((i) => (
                <ProductImage
                  key={i}
                  src={effectiveSlides[i].detailImage}
                  alt={effectiveSlides[i].detailAlt}
                  fill
                  sizes="(min-width: 1024px) 25vw, 33vw"
                  style={{ objectPosition: effectiveSlides[i].detailPosition }}
                  className={`object-cover transition-opacity duration-700 ease-in-out ${i === active ? "opacity-100" : "opacity-0"
                    }`}
                />
              ))}
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}

// ── Sale countdown (DD : HH : MM : SS to the sale's end) ────────────────

function SaleCountdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now === null) {
    return (
      <div className="mt-8 flex items-center justify-center lg:justify-start gap-3">
        <span className="flex items-center gap-3">
          <span className="flex flex-col items-center">
            <span className="font-heading text-3xl sm:text-4xl text-primary leading-none tabular-nums opacity-0">00</span>
            <span className="mt-1 text-[10px] font-medium tracking-[0.25em] uppercase text-foreground/50 opacity-0">days</span>
          </span>
        </span>
      </div>
    );
  }

  const remaining = Math.max(0, new Date(endsAt).getTime() - now);
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  const units = [
    { label: "days", value: pad(days) },
    { label: "hrs", value: pad(hours) },
    { label: "min", value: pad(minutes) },
    { label: "sec", value: pad(seconds) },
  ];

  return (
    <div className="mt-8 flex items-center justify-center lg:justify-start gap-3">
      {units.map((u, i) => (
        <span key={u.label} className="flex items-center gap-3">
          <span className="flex flex-col items-center">
            <span className="font-heading text-3xl sm:text-4xl text-primary leading-none tabular-nums">
              {u.value}
            </span>
            <span className="mt-1 text-[10px] font-medium tracking-[0.25em] uppercase text-foreground/50">
              {u.label}
            </span>
          </span>
          {i < units.length - 1 && (
            <span className="text-xl text-foreground/30 self-start pt-1.5">:</span>
          )}
        </span>
      ))}
    </div>
  );
}