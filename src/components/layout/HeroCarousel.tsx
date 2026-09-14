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
};

const AUTOPLAY_MS = 5000;

const slides: HeroSlide[] = [
  {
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
  // {
  //   eyebrow: "Beads & Findings",
  //   headingLine1: "DIY Jewelry",
  //   headingLine2: "Supplies & Beads",
  //   ctaLabel: "Shop Beads",
  //   ctaHref: "/category/beads",
  //   mainImage: "/carousel/offer-3-main.jpg",
  //   mainPosition: "center",
  //   detailImage: "/carousel/offer-3-detail.jpg",
  //   detailPosition: "center",
  //   mainAlt: "A collection of colorful beaded bracelets arranged on display",
  //   detailAlt: "Colorful braided bracelets with beads",
  // },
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

// `isSignedUp` is derived server-side (the homepage's already-fetched real
// user) and passed down as a prop — no client-side re-fetch here.
export function HeroCarousel({ isSignedUp = false }: { isSignedUp?: boolean }) {
  const [active, setActive] = useState(0);
  const [wrap, setWrap] = useState<WrapState>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearPending = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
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
          setWrap(prev);
          timers.current.push(setTimeout(() => setWrap(null), WRAP_MS));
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

  const previousIndex = (active - 1 + slides.length) % slides.length;
  const preloadIndex = (active + 1) % slides.length;
  const renderedIndexes = [previousIndex, active, preloadIndex];

  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto px-3 sm:px-5 lg:px-12">
        {/* Fixed desktop grid row height and explicit 12-column grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 lg:row-span-1 min-[112rem]:h-240 2xl:h-200 xl:h-180 lg:h-140 gap-4 items-center relative pb-8 lg:pb-0">

          {/* 1. TEXT CONTENT */}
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
                  <p className="mb-5 text-xs font-medium tracking-[0.3em] uppercase text-foreground/50">
                    {slide.eyebrow}
                  </p>
                  <h1 className="font-heading text-5xl sm:text-6xl lg:text-[4.25rem] font-normal text-foreground leading-[1.05] tracking-tight italic">
                    {slide.headingLine1}
                    <br />
                    {slide.headingLine2}
                  </h1>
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
                      {isSignedUp && slide.ctaHref === "/register" ? "Get 15% Off" : slide.ctaLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Indicator */}
            <div className="mt-10 lg:mt-16">
              <CarouselIndicator
                total={slides.length}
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
                  src={slides[i].mainImage}
                  alt={slides[i].mainAlt}
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 50vw, 66vw"
                  style={{ objectPosition: slides[i].mainPosition }}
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
                  src={slides[i].detailImage}
                  alt={slides[i].detailAlt}
                  fill
                  sizes="(min-width: 1024px) 25vw, 33vw"
                  style={{ objectPosition: slides[i].detailPosition }}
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