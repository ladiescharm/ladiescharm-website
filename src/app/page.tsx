import Link from "next/link";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { ProductCard } from "@/components/ui/ProductCard";
import { CategoryCard } from "@/components/ui/CategoryCard";
import { getTopCategories } from "@/lib/data/categories";
import { getFeaturedProducts, getNewArrivals } from "@/lib/data/products";
import { Star, ArrowRight, Sparkles, ExternalLink } from "lucide-react";
import { Testimonial } from "@/lib/types";
import { DarazIcon } from "@/components/svg/DarazIcon";
// import { LadiesCharmLogo } from "@/components/svg/LadiesCharmLogo";

const testimonials: Testimonial[] = [
  {
    id: "1",
    name: "Jamil Rahman",
    location: "Verified Buyer",
    rating: 5,
    comment: "thank you so much. i am happy with my purchase and also got 16 jumprings as well as a gift. really appreciated🙏❤😊",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/34-37-diy-6-12-24-i598132528-s2762569531.html",
  },
  {
    id: "2",
    name: "Amra Areez",
    location: "Verified Buyer",
    rating: 5,
    comment: "best bag hooks in best price. received in very good quality. they even gave me a free gift.",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/i597984803-s4004349985.html",
  },
  {
    id: "3",
    name: "m.junaid55720",
    location: "Verified Buyer",
    rating: 5,
    comment: "buhat acha hai mashallah 🤌🏻 ma tu sab ko recommend ka ge bgair Kuch sochy AP buy kar sakty han",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/34-37-6-12-24-i598132528-s2762569532.html",
  },
  {
    id: "4",
    name: "zeeshan",
    location: "Verified Buyer",
    rating: 5,
    comment: "goodVariety: goodQuality: 😊👍 sab bohat ziyada acha hai or packing to bohat acha hai",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/50-8-70-i885016398-s3998834947.html",
  },
  {
    id: "5",
    name: "sobiaashir832",
    location: "Verified Buyer",
    rating: 5,
    comment: "I received my parcel bangles are beautiful 😍 I am love in it",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/i948684628-s14012175581.html",
  },
  {
    id: "6",
    name: "Amara",
    location: "Verified Buyer",
    rating: 5,
    comment: "It is so beautiful peice of jwellery. as same as shown here. mashaAllah. the seller even kept a complimentary gift with it i loved it. thankyou for that and i do recommend to more people as well.",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/i750765008-s4006455749.html",
  },
  {
    id: "7",
    name: "Fariya Pervaiz",
    location: "Verified Buyer",
    rating: 5,
    comment: "The beads were soooo pretty and I got a free gift too, tysm.",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/50-8-70-i885016398-s3988284323.html",
  },
  {
    id: "8",
    name: "Abdul rahim",
    location: "Verified Buyer",
    rating: 5,
    comment: "Material: bestDesign: same as shown in picthank you for a gift 🎁",
    fromDaraz: true,
    link: "https://www.daraz.pk/products/100150-10-8-6-i937961605-s3996372052.html",
  },
];

const MAX_HOME_CATEGORIES = 4;

export default async function Home() {
  const [topCategories, featuredProducts, newArrivals] = await Promise.all([
    getTopCategories(),
    getFeaturedProducts(),
    getNewArrivals(),
  ]);
  const displayedCategories = topCategories.slice(0, MAX_HOME_CATEGORIES);
  const hasMoreCategories = topCategories.length > MAX_HOME_CATEGORIES;
  return (
    <>
      {/* ───── Hero Section ───── */}
      <section className="relative overflow-hidden bg-linear-to-br from-ivory via-blush to-champagne">
        {/* Decorative elements */}
        <div className="absolute top-20 left-10 w-72 h-72 bg-rose-petal/5 rounded-full blur-3xl" />
        <div className="absolute bottom-10 right-10 w-96 h-96 bg-velvet/5 rounded-full blur-3xl" />
        <div className="absolute top-1/4 right-1/4 w-4 h-4 bg-rose-petal/20 rounded-full" />
        <div className="absolute top-1/3 left-1/3 w-3 h-3 bg-velvet/15 rounded-full" />
        <div className="absolute bottom-1/4 left-1/4 w-5 h-5 bg-rose-petal/10 rounded-full" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left: Text */}
            <div className="text-center lg:text-left animate-fade-in-up">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/60 backdrop-blur-sm text-xs font-medium text-velvet mb-6">
                <Sparkles className="w-3.5 h-3.5" />
                New Collection Available
              </div>
              <h2 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold text-charcoal leading-[1.1] tracking-tight">
                Adorn Your
                <span className="block text-rose-petal">Story</span>
              </h2>
              <p className="mt-6 text-base lg:text-lg text-charcoal/70 max-w-lg mx-auto lg:mx-0 leading-relaxed">
                Discover handcrafted jewelry, premium beads, and unique
                accessories. Every piece tells a story — let yours shine.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
                <Link href="/category/all">
                  <ShimmerButton size="lg">
                    Shop Collection
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </ShimmerButton>
                </Link>
                <Link
                  href="#categories"
                  className="text-sm font-medium text-charcoal hover:text-rose-petal transition-colors underline underline-offset-4 decoration-rose-petal/30"
                >
                  Explore Categories
                </Link>
              </div>
              {/* Mini stats */}
              <div className="mt-12 flex items-center gap-8 justify-center lg:justify-start">
                <div>
                  <p className="font-heading text-2xl font-bold text-charcoal">
                    500+
                  </p>
                  <p className="text-xs text-muted-foreground">Products</p>
                </div>
                <div className="w-px h-10 bg-border" />
                <div>
                  <p className="font-heading text-2xl font-bold text-charcoal">
                    1k+
                  </p>
                  <p className="text-xs text-muted-foreground">Happy Customers</p>
                </div>
                <div className="w-px h-10 bg-border" />
                <div>
                  <p className="font-heading text-2xl font-bold text-charcoal">
                    50+
                  </p>
                  <p className="text-xs text-muted-foreground">Cities</p>
                </div>
              </div>
            </div>

            {/* Right: Decorative composition */}
            <div className="relative hidden lg:block">
              <div className="relative w-full aspect-square max-w-md mx-auto">
                {/* Main circle */}
                <div className="absolute inset-8 rounded-full bg-linear-to-br from-rose-petal/20 via-champagne to-blush border border-rose-petal/10" />
                {/* Inner ring */}
                <div className="absolute inset-16 rounded-full bg-linear-to-tl from-blush via-white to-champagne border border-white/50 shadow-xl" />
                {/* Center icon */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <span className="font-heading text-7xl text-rose-petal/20">
                      ✦
                    </span>
                    <p className="font-heading text-sm text-velvet/50 tracking-[0.3em] uppercase mt-2">
                      Since 2025
                    </p>
                  </div>
                </div>
                {/* Floating decorative dots */}
                <div className="absolute top-4 right-16 w-8 h-8 rounded-full bg-rose-petal/15" />
                <div className="absolute bottom-12 left-4 w-6 h-6 rounded-full bg-velvet/10" />
                <div className="absolute top-1/3 -left-2 w-4 h-4 rounded-full bg-rose-petal/20" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───── Shop by Category ───── */}
      <section className="py-16 lg:py-24 bg-ivory">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-rose-petal mb-2">
              Browse
            </p>
            <h2 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal" id="categories">
              Shop by Category
            </h2>
            <p className="mt-3 text-muted-foreground max-w-md mx-auto">
              From dazzling beads to ready-to-wear jewelry — find everything you
              need in one place.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 stagger-children">
            {displayedCategories.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))}
          </div>

          {hasMoreCategories && (
            <div className="mt-10 flex justify-center">
              <Link
                href="/category/all"
                className="inline-flex items-center gap-2 text-sm font-medium text-rose-petal hover:text-velvet transition-colors border border-rose-petal/30 hover:border-rose-petal px-6 py-3 rounded-full"
              >
                Browse All Categories
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ───── Featured Products ───── */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-rose-petal mb-2">
                Handpicked
              </p>
              <h2 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
                Featured Products
              </h2>
            </div>
            <Link
              href="/category/jewelry"
              className="hidden sm:flex items-center gap-1 text-sm font-medium text-rose-petal hover:text-velvet transition-colors"
            >
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          <div className="sm:hidden mt-8 text-center">
            <Link
              href="/category/jewelry"
              className="inline-flex items-center gap-1 text-sm font-medium text-rose-petal hover:text-velvet transition-colors"
            >
              View all products
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ───── Banner / CTA ───── */}
      <section className="py-16 lg:py-24 bg-linear-to-r from-velvet via-rose-petal to-velvet relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-1/4 w-64 h-64 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-48 h-48 bg-white rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative">
          <h2 className="font-heading text-3xl lg:text-4xl font-bold text-white">
            Craft Your Own Jewelry
          </h2>
          <p className="mt-4 text-white/80 max-w-lg mx-auto">
            Browse our collection of beads, findings, and tools. Choose your
            colours, sizes, and materials — and we&apos;ll help bring your vision to life.
          </p>
          <div className="mt-8">
            <Link href="/category/findings">
              <ShimmerButton
                size="lg"
                className="bg-white text-velvet hover:bg-blush hover:text-charcoal"
              >
                Shop Findings & Supplies
              </ShimmerButton>
            </Link>
          </div>
        </div>
      </section>

      {/* ───── New Arrivals ───── */}
      <section className="py-16 lg:py-24 bg-ivory">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-rose-petal mb-2">
                Just In
              </p>
              <h2 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
                New Arrivals
              </h2>
            </div>
            <Link
              href="/category/beads"
              className="hidden sm:flex items-center gap-1 text-sm font-medium text-rose-petal hover:text-velvet transition-colors"
            >
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
            {newArrivals.slice(0, 8).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* ───── Testimonials ───── */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-rose-petal mb-2">
              Loved by thousands
            </p>
            <h2 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
              What Our Customers Say
            </h2>
          </div>

          {/* Infinite scrolling marquee track */}
          <div className="reviews-track overflow-hidden -mx-4 px-4 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <div className="flex gap-6 w-max animate-marquee-slow">
              {[...testimonials, ...testimonials].map((t, idx) => (
                <div
                  key={`${t.id}-${idx}`}
                  className="relative p-6 rounded-2xl bg-champagne/40 border border-border/50 hover:border-rose-petal/30 hover:shadow-lg hover:shadow-rose-petal/5 transition-all duration-300 flex flex-col w-72 shrink-0"
                >
                  {/* Top row: stars + link */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${
                            i < t.rating
                              ? "text-rose-petal fill-rose-petal"
                              : "text-border"
                          }`}
                        />
                      ))}
                    </div>
                    {t.link && (
                      <a
                        href={t.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View original review"
                        className="w-6 h-6 flex items-center justify-center rounded-full text-muted-foreground hover:text-rose-petal hover:bg-rose-petal/10 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-sm text-charcoal/80 leading-relaxed mb-4 flex-1">
                    &ldquo;{t.comment}&rdquo;
                  </p>
                  {/* Bottom row: author info + Daraz icon */}
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-sm font-semibold text-charcoal">
                        {t.name}
                      </p>
                      <p className="text-xs text-muted-foreground">{t.location}</p>
                    </div>
                    {t.fromDaraz && (
                      <DarazIcon className="w-5 h-5 text-muted-foreground/40 shrink-0" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ───── Newsletter ───── */}
      <section className="py-16 lg:py-24 bg-linear-to-br from-blush via-champagne to-blush">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            Stay in the Loop
          </h2>
          <p className="mt-3 text-charcoal/70">
            Be the first to know about new arrivals, exclusive offers, and
            styling tips.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
            <input
              type="email"
              placeholder="Enter your email"
              className="flex-1 px-5 py-3 rounded-full border border-border bg-white/80 text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal"
            />
            <ShimmerButton>Subscribe</ShimmerButton>
          </div>
          <p className="mt-3 text-xs text-charcoal/50">
            No spam, unsubscribe anytime.
          </p>
        </div>
      </section>
    </>
  );
}
