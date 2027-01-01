"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatPrice } from "@/lib/utils";
import { getSaleUnitPrice } from "@/lib/item-pricing";
import type { ResolvedHeroSlide } from "@/lib/data/products";
import { CarouselIndicator, WRAP_MS } from "./CarouselIndicator";

const AUTOPLAY_MS = 5000;
const SWIPE_THRESHOLD_PX = 45;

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
  return true;
}

export function HeroCarousel({
  isSignedUp = false,
  storeSale = null,
  signupDiscount = null,
  slides,
}: {
  isSignedUp?: boolean;
  storeSale?: { name: string; discountPercent: number; endsAt: string } | null;
  signupDiscount?: SignupDiscountConfig | null;
  slides: ResolvedHeroSlide[];
}) {
  // Store-sale and signup slides participate only while their sale is live.
  const effectiveSlides = slides.filter(
    (s) =>
      Boolean(s.mainImage) &&
      (s.kind !== "store_sale" || Boolean(storeSale)) &&
      (s.kind !== "signup" || isSignupDiscountLive(signupDiscount))
  );

  const [active, setActive] = useState(0);
  const [firstImageReady, setFirstImageReady] = useState(false);
  const [wrap, setWrap] = useState<WrapState>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const touchStartXRef = useRef<number | null>(null);

  const clearPending = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const goTo = useCallback(
    (rawIndex: number) => {
      const total = effectiveSlides.length;
      if (total <= 1) return;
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
    if (effectiveSlides.length <= 1) return;
    const id = setInterval(() => {
      goTo((active + 1) % effectiveSlides.length);
    }, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [active, goTo, effectiveSlides.length]);

  useEffect(() => clearPending, [clearPending]);

  if (effectiveSlides.length === 0) return null;

  const safeActive = active < effectiveSlides.length ? active : 0;
  const currentSlide = effectiveSlides[safeActive];
  const discountPercent = storeSale?.discountPercent ?? 0;
  const mainDisplayPrice = getSaleUnitPrice(
    currentSlide.mainProductPrice,
    discountPercent
  );
  const detailDisplayPrice = getSaleUnitPrice(
    currentSlide.detailProductPrice,
    discountPercent
  );
  const previousIndex =
    (safeActive - 1 + effectiveSlides.length) % effectiveSlides.length;
  const preloadIndex = (safeActive + 1) % effectiveSlides.length;
  // Opacity alone doesn't prevent a browser from downloading hidden slides.
  const renderedIndexes = firstImageReady || safeActive !== 0
    ? Array.from(new Set([safeActive, preloadIndex, previousIndex]))
    : [safeActive];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || effectiveSlides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX;
    if (endX == null) return;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < SWIPE_THRESHOLD_PX) return;
    if (deltaX < 0) {
      goTo(safeActive + 1);
    } else {
      goTo(safeActive - 1);
    }
  };

  return (
    <section
      className="relative overflow-hidden bg-background"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="mx-auto px-3 sm:px-5 lg:px-12">
        {/* Fixed desktop grid row height and explicit 12-column grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 lg:row-span-1 min-[112rem]:h-240 2xl:h-200 xl:h-180 lg:h-140 gap-4 items-center relative pb-8 lg:pb-0">
          {/* 1. TEXT CONTENT */}
          <div className="relative z-20 w-full lg:col-span-5 lg:col-start-1 lg:row-start-1 flex flex-col justify-center text-center lg:text-left py-10 lg:py-0">
            <div className="relative h-96 sm:h-84 lg:min-h-84">
              {effectiveSlides.map((slide, i) => {
                const isStoreSale = slide.kind === "store_sale";
                const isSignup = slide.kind === "signup";
                return (
                  <div
                    key={slide.id}
                    className={
                      i === safeActive
                        ? "relative opacity-100 transition-opacity duration-700 ease-in-out"
                        : "absolute inset-0 opacity-0 pointer-events-none transition-opacity duration-700 ease-in-out"
                    }
                  >
                    <p className="mb-5 text-xs font-medium tracking-[0.3em] uppercase text-foreground/50">
                      {isStoreSale
                        ? storeSale?.name || slide.eyebrow || "Limited Time Sale"
                        : slide.eyebrow}
                    </p>
                    <h1 className="font-heading text-5xl sm:text-6xl lg:text-[4.25rem] font-normal text-foreground leading-[1.05] tracking-tight italic">
                      {isStoreSale
                        ? `${storeSale?.discountPercent ?? 0}% Off Everything`
                        : isSignup
                          ? `${signupDiscount?.discountPercent ?? 15}% Off`
                          : slide.headingLine1}
                      <br />
                      {isStoreSale ? "Store-Wide" : slide.headingLine2}
                    </h1>
                    {isStoreSale && storeSale?.endsAt && (
                      <SaleCountdown endsAt={storeSale.endsAt} />
                    )}
                    <div className="mt-10 flex justify-center lg:justify-start">
                      <Link
                        href={
                          isSignedUp && slide.ctaHref === "/register"
                            ? "/?r=c"
                            : slide.ctaHref
                        }
                        onClick={() => {
                          if (isSignedUp && slide.ctaHref === "/register") {
                            window.dispatchEvent(new CustomEvent("charm:open-referral"));
                          }
                        }}
                        className="inline-flex items-center justify-center px-10 py-4 border border-foreground text-foreground text-xs font-medium tracking-[0.2em] uppercase hover:bg-foreground hover:text-background transition-colors duration-300 bg-background sm:bg-background/80 sm:backdrop-blur-xs lg:bg-transparent"
                      >
                        {isSignedUp && slide.ctaHref === "/register"
                          ? `Get ${signupDiscount?.discountPercent ?? 15}% Off`
                          : slide.ctaLabel}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Indicator */}
            <div className="mt-10 lg:mt-16">
              <CarouselIndicator
                total={effectiveSlides.length}
                active={safeActive}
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
                  key={effectiveSlides[i].id}
                  src={effectiveSlides[i].mainImage}
                  alt={effectiveSlides[i].mainAlt}
                  fill
                  preload={i === 0}
                  fetchPriority={i === safeActive ? "high" : "low"}
                  onLoad={i === 0 ? () => setFirstImageReady(true) : undefined}
                  onError={i === 0 ? () => setFirstImageReady(true) : undefined}
                  sizes="(min-width: 1024px) 50vw, 66vw"
                  style={{ objectPosition: "center" }}
                  className={`object-cover transition-opacity duration-700 ease-in-out ${
                    i === safeActive ? "opacity-100" : "opacity-0"
                  }`}
                />
              ))}
              {/* Soft gradient scrim where text overlays the image */}
              <div className="hidden lg:block absolute inset-y-0 left-0 w-2/5 bg-linear-to-r from-background/80 via-background/30 to-transparent pointer-events-none" />
              {currentSlide.mainProductSlug && (
                <Link
                  href={`/product/${currentSlide.mainProductSlug}`}
                  aria-label={`View ${currentSlide.mainProductName || currentSlide.mainAlt}`}
                  title={currentSlide.mainProductName || currentSlide.mainAlt}
                  className="group/pill absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 inline-flex items-center gap-2.5 max-w-[calc(100%-1.5rem)] rounded-full border border-border/70 bg-background/85 backdrop-blur-md pl-3.5 pr-1.5 py-1.5 shadow-sm transition-all duration-200 hover:bg-background hover:border-primary/50 hover:shadow-md"
                >
                  <span className="min-w-0 text-left">
                    <span className="block truncate max-w-[10.5rem] sm:max-w-[14rem] text-[11px] sm:text-xs font-medium text-foreground leading-tight">
                      {currentSlide.mainProductName || currentSlide.mainAlt}
                    </span>
                    {mainDisplayPrice > 0 && (
                      <span className="block text-[10px] sm:text-[11px] font-semibold text-primary tabular-nums leading-tight mt-0.5">
                        {formatPrice(mainDisplayPrice)}
                      </span>
                    )}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-colors group-hover/pill:bg-primary group-hover/pill:text-primary-foreground">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              )}
            </div>

            {/* 3. DETAIL IMAGE (1/3 width on mobile, standard grid sizing on lg+) */}
            <div className="relative z-10 w-1/3 lg:w-full h-72 sm:h-120 lg:h-[85%] lg:col-span-3 lg:col-start-10 lg:row-start-1 overflow-hidden lg:justify-self-end">
              {renderedIndexes.map((i) => (
                <ProductImage
                  key={effectiveSlides[i].id}
                  src={
                    effectiveSlides[i].detailImage || effectiveSlides[i].mainImage
                  }
                  alt={effectiveSlides[i].detailAlt}
                  fill
                  fetchPriority={i === safeActive ? "auto" : "low"}
                  sizes="(min-width: 1024px) 25vw, 33vw"
                  style={{ objectPosition: "center" }}
                  className={`object-cover transition-opacity duration-700 ease-in-out ${
                    i === safeActive ? "opacity-100" : "opacity-0"
                  }`}
                />
              ))}
              {currentSlide.detailProductSlug && (
                <Link
                  href={`/product/${currentSlide.detailProductSlug}`}
                  aria-label={`View ${currentSlide.detailProductName || currentSlide.detailAlt}`}
                  title={currentSlide.detailProductName || currentSlide.detailAlt}
                  className="group/pill absolute bottom-2.5 right-2.5 sm:bottom-4 sm:right-4 z-20 inline-flex items-center gap-2 max-w-[calc(100%-1.25rem)] rounded-full border border-border/70 bg-background/85 backdrop-blur-md pl-2.5 sm:pl-3.5 pr-1.5 py-1 sm:py-1.5 shadow-sm transition-all duration-200 hover:bg-background hover:border-primary/50 hover:shadow-md"
                >
                  <span className="sm:hidden text-[11px] font-medium text-foreground">
                    Shop
                  </span>
                  <span className="hidden sm:block min-w-0 text-left">
                    <span className="block truncate max-w-[9.5rem] xl:max-w-[12rem] text-xs font-medium text-foreground leading-tight">
                      {currentSlide.detailProductName || currentSlide.detailAlt}
                    </span>
                    {detailDisplayPrice > 0 && (
                      <span className="block text-[11px] font-semibold text-primary tabular-nums leading-tight mt-0.5">
                        {formatPrice(detailDisplayPrice)}
                      </span>
                    )}
                  </span>
                  <span className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-colors group-hover/pill:bg-primary group-hover/pill:text-primary-foreground">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              )}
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
    const initialId = setTimeout(() => setNow(Date.now()), 0);
    const intervalId = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(initialId);
      clearInterval(intervalId);
    };
  }, []);

  const remaining =
    now !== null ? Math.max(0, new Date(endsAt).getTime() - now) : 0;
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
              {now !== null ? u.value : "00"}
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
