import Link from "next/link";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { ProductCard } from "@/components/ui/ProductCard";
import { CategoryCard } from "@/components/ui/CategoryCard";
import { BeadedDivider } from "@/components/ui/BeadedDivider";
import { getTopCategories } from "@/lib/data/categories";
import {
  getFeaturedProducts,
  getNewArrivals,
  resolveHeroSlides,
} from "@/lib/data/products";
import {
  getFeaturedTestimonials,
  getReviewSummaries,
} from "@/lib/data/reviews";
import { Star, ArrowRight, ExternalLink } from "lucide-react";
import { Testimonial } from "@/lib/types";
import { DarazIcon } from "@/components/svg/DarazIcon";
import { HomeNewsletterForm } from "@/components/layout/HomeNewsletterForm";
import { HeroCarousel } from "@/components/layout/HeroCarousel";
import { Marquee } from "@/components/shadcn-space/animations/marquee";
import { Suspense } from "react";
import { getStorefrontSale, getStorefrontUser, storefrontCard, storefrontImage } from "@/lib/data/storefront";
import { getSignupDiscount } from "@/app/actions/coupons";
import { getHeroSlidesConfig } from "@/app/admin/actions";

const fallbackTestimonials: Testimonial[] = [
  {
    id: "1",
    name: "Jamil Rahman",
    location: "Verified Buyer",
    rating: 5,
    comment: "thank you so much. i am happy with my purchase and also got 16 jumprings as well as a gift. really appreciated🙏❤😊",
    fromDaraz: false,
    link: "/product/swivel-clasp-gold-and-silver-trigger-snap-hook-34mm-gold-and-37mm-silver-metal-buckle-clips-for-keychains-bags-diy-crafting-6-12-24-pcs",
  },
  {
    id: "2",
    name: "Amra Areez",
    location: "Verified Buyer",
    rating: 5,
    comment: "best bag hooks in best price. received in very good quality. they even gave me a free gift.",
    fromDaraz: false,
    link: "/product/3-6-pairs-of-360-degree-rotatable-gold-keychain-clip-with-durable-lock-for-handbags-bags-and-diy-accessories-high-quality-metal-swivel-snap-hook",
  },
  {
    id: "3",
    name: "m.junaid55720",
    location: "Verified Buyer",
    rating: 5,
    comment: "buhat acha hai mashallah 🤌🏻 ma tu sab ko recommend ka ge bgair Kuch sochy AP buy kar sakty han",
    fromDaraz: false,
    link: "/product/swivel-clasp-gold-and-silver-trigger-snap-hook-34mm-gold-and-37mm-silver-metal-buckle-clips-for-keychains-bags-diy-crafting-6-12-24-pcs",
  },
  {
    id: "4",
    name: "zeeshan",
    location: "Verified Buyer",
    rating: 5,
    comment: "goodVariety: goodQuality: 😊👍 sab bohat ziyada acha hai or packing to bohat acha hai",
    fromDaraz: false,
    link: "/product/50pcs-glass-crackle-beads-70-plus-colors-of-8mm-round-shape-beads-superior-eye-catching-glitter-shine-multicolor-mix-for-jewelry-making",
  },
  {
    id: "5",
    name: "sobiaashir832",
    location: "Verified Buyer",
    rating: 5,
    comment: "I received my parcel bangles are beautiful 😍 I am love in it",
    fromDaraz: false,
    link: "/product/gold-silver-color-trendy-bangles-set-fancy-pakistani-wedding-mehndi-party-wear-jewelry",
  },
  {
    id: "6",
    name: "Amara",
    location: "Verified Buyer",
    rating: 5,
    comment: "It is so beautiful peice of jwellery. as same as shown here. mashaAllah. the seller even kept a complimentary gift with it i loved it. thankyou for that and i do recommend to more people as well.",
    fromDaraz: false,
    link: "/product/afghani-jewelry-set-colorful-handmade-gold-plated-necklace-earrings-with-or-without-tikka-for-women-traditional-set",
  },
  {
    id: "7",
    name: "Fariya Pervaiz",
    location: "Verified Buyer",
    rating: 5,
    comment: "The beads were soooo pretty and I got a free gift too, tysm.",
    fromDaraz: false,
    link: "/product/50pcs-glass-crackle-beads-70-plus-colors-of-8mm-round-shape-beads-superior-eye-catching-glitter-shine-multicolor-mix-for-jewelry-making",
  },
  {
    id: "8",
    name: "Abdul rahim",
    location: "Verified Buyer",
    rating: 5,
    comment: "Material: bestDesign: same as shown in picthank you for a gift 🎁",
    fromDaraz: false,
    link: "/product/beads-100-pcs-10mm-8mm-6mm-vibrant-gold-silver-ghungroo-beads-noisy-and-noiseless-ghungru-charm-beads-for-craft-diy",
  },
];

const MAX_HOME_CATEGORIES = 4;

async function getHomeProducts() {
  const [featuredProducts, newArrivals] = await Promise.all([
    getFeaturedProducts(),
    getNewArrivals(),
  ]);
  return { featuredProducts, newArrivals };
}

export default async function Home() {
  const products = getHomeProducts();
  const testimonials = getFeaturedTestimonials(10);
  const slides = getHeroSlidesConfig().then((configs) =>
    resolveHeroSlides(configs, products.then(({ featuredProducts, newArrivals }) =>
      [...featuredProducts, ...newArrivals]
    ))
  );
  const [user, topCategories, storeSale, signupDiscount, heroSlides] = await Promise.all([
    getStorefrontUser(),
    getTopCategories(),
    getStorefrontSale(),
    getSignupDiscount(),
    slides,
  ]);
  const displayedCategories = topCategories.slice(0, MAX_HOME_CATEGORIES);

  return (
    <>
      {/* ───── Hero Section ───── */}
      <HeroCarousel
        isSignedUp={Boolean(user)}
        storeSale={storeSale}
        signupDiscount={signupDiscount}
        slides={heroSlides.map((slide) => ({
          ...slide,
          mainImage: storefrontImage(slide.mainImage),
          detailImage: storefrontImage(slide.detailImage),
        }))}
      />

      <BeadedDivider className="py-8 bg-background" />

      {/* ───── Shop by Category ───── */}
      <section className="py-16 lg:py-24 bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-primary mb-2">
              Browse
            </p>
            <h2 className="font-heading text-3xl lg:text-4xl font-bold text-foreground" id="categories">
              Shop by Category
            </h2>
            <p className="mt-3 text-muted-foreground max-w-md mx-auto">
              From dazzling beads to ready-to-wear jewelry — find everything you
              need in one place.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
            {displayedCategories.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))}
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="min-h-screen" />}>
        <HomeCollections products={products} testimonials={testimonials} salePercent={storeSale?.discountPercent} />
      </Suspense>
    </>
  );
}

async function HomeCollections({
  products,
  testimonials: testimonialsPromise,
  salePercent,
}: {
  products: ReturnType<typeof getHomeProducts>;
  testimonials: Promise<Testimonial[]>;
  salePercent?: number;
}) {
  const { featuredProducts, newArrivals } = await products;
  const productIds = [...new Set([...featuredProducts, ...newArrivals].map((p) => p.id))];
  const [reviewSummaries, dbTestimonials] = await Promise.all([
    getReviewSummaries(productIds),
    testimonialsPromise,
  ]);
  const testimonials = dbTestimonials.length >= 4 ? dbTestimonials : fallbackTestimonials;

  return (
    <>
      {/* ───── Featured Products ───── */}
      <section className="py-16 lg:py-24 bg-card" style={{ contentVisibility: "auto", containIntrinsicSize: "0 400px" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-primary mb-2">
                Handpicked
              </p>
              <h2 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
                Featured Products
              </h2>
            </div>
            <Link
              href="/shop"
              className="hidden sm:flex items-center gap-1 text-sm font-medium text-primary hover:text-accent-foreground transition-colors"
            >
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={storefrontCard(product)} salePercent={salePercent} reviewSummary={reviewSummaries.get(product.id)} />
            ))}
          </div>

          <div className="sm:hidden mt-8 text-center">
            <Link
              href="/shop"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-accent-foreground transition-colors"
            >
              View all products
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <BeadedDivider className="py-8 bg-card" count={5} dotSize="sm" />

      {/* ───── Banner / CTA ───── */}
      <section className="py-16 lg:py-24 bg-linear-to-br from-banner-from via-banner-via to-banner-to relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-1/4 w-64 h-64 bg-card rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-48 h-48 bg-card rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative">
          <h2 className="font-heading text-3xl lg:text-4xl font-bold text-banner-foreground">
            Craft Your Own Jewelry
          </h2>
          <p className="mt-4 text-banner-foreground/80 max-w-lg mx-auto">
            Browse our collection of beads, findings, and tools. Choose your
            colours, sizes, and materials — and we&apos;ll help bring your vision to life.
          </p>
          <div className="mt-8 flex flex-col items-center">
            <Link href="/category/jewelry-making-findings">
              <ShimmerButton
                variant="secondary"
              >
                Shop Findings & Supplies
              </ShimmerButton>
            </Link>
          </div>
        </div>
      </section>

      {/* ───── New Arrivals ───── */}
      <section className="py-16 lg:py-24 bg-background" style={{ contentVisibility: "auto", containIntrinsicSize: "0 500px" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-primary mb-2">
                Just In
              </p>
              <h2 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
                New Arrivals
              </h2>
            </div>
            <Link
              href="/shop?new=1"
              className="hidden sm:flex items-center gap-1 text-sm font-medium text-primary hover:text-accent-foreground transition-colors"
            >
              See more
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={storefrontCard(product)} salePercent={salePercent} reviewSummary={reviewSummaries.get(product.id)} />
            ))}
          </div>

          <div className="sm:hidden mt-8 text-center">
            <Link
              href="/shop?new=1"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-accent-foreground transition-colors"
            >
              See more new arrivals
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <BeadedDivider className="py-8 bg-background" count={5} dotSize="sm" />

      {/* ───── Testimonials ───── */}
      <section className="py-16 lg:py-24 bg-card" style={{ contentVisibility: "auto", containIntrinsicSize: "0 400px" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-primary mb-2">
              Loved by thousands
            </p>
            <h2 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
              What Our Customers Say
            </h2>
          </div>

          {/* Infinite scrolling marquee track */}
          <Marquee
            pauseOnHover
            repeat={2}
            style={{ "--duration": "40s" } as React.CSSProperties}
            className="overflow-hidden -mx-4 px-4 mask-[linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
          >
              {testimonials.map((t, idx) => (
                <div
                  key={`${t.id}-${idx}`}
                  className="relative p-6 rounded-2xl bg-secondary/40 border border-border/50 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 flex flex-col w-72 shrink-0"
                >
                  {/* Top row: stars + link */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < t.rating
                              ? "text-primary fill-primary"
                              : "text-border"
                            }`}
                        />
                      ))}
                    </div>
                    {t.link && (
                      <Link
                        href={t.link}
                        title="View reviewed product"
                        className="w-6 h-6 flex items-center justify-center rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                  <p className="text-sm text-foreground/80 leading-relaxed mb-4 flex-1">
                    &ldquo;{t.comment}&rdquo;
                  </p>
                  {/* Bottom row: author info + Daraz icon */}
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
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
          </Marquee>
        </div>
      </section>

      {/* ───── Newsletter ───── */}
      <section className="py-16 lg:py-24 bg-linear-to-br from-muted via-secondary to-muted" style={{ contentVisibility: "auto", containIntrinsicSize: "0 300px" }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            Stay in the Loop
          </h2>
          <p className="mt-3 text-foreground/70">
            Be the first to know about new arrivals, exclusive offers, and
            styling tips.
          </p>
          <HomeNewsletterForm />
          <p className="mt-3 text-xs text-foreground/50">
            No spam, unsubscribe anytime.
          </p>
        </div>
      </section>
    </>
  );
}
