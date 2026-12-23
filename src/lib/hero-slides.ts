export type HeroSlideKind = "standard" | "store_sale" | "signup";

export interface HeroSlideConfig {
  id: string;
  eyebrow: string;
  headingLine1: string;
  headingLine2: string;
  ctaLabel: string;
  ctaHref: string;
  mainProductSlug: string;
  mainImageIndex: number;
  detailProductSlug: string;
  detailImageIndex: number;
  enabled: boolean;
  kind?: HeroSlideKind;
}

export const DEFAULT_HERO_SLIDES: HeroSlideConfig[] = [
  {
    id: "store-sale",
    eyebrow: "Limited Time Sale",
    headingLine1: "Store-Wide",
    headingLine2: "",
    ctaLabel: "Shop the Sale",
    ctaHref: "/shop",
    mainProductSlug: "synthetic-pearls-and-ruby-braided-clover-pearl-set",
    mainImageIndex: 0,
    detailProductSlug: "synthetic-pearls-and-ruby-braided-clover-pearl-set",
    detailImageIndex: 1,
    enabled: true,
    kind: "store_sale",
  },
  {
    id: "signup",
    eyebrow: "Welcome Offer",
    headingLine1: "15% Off",
    headingLine2: "First 3 Orders",
    ctaLabel: "Sign Up & Collect",
    ctaHref: "/register",
    mainProductSlug: "crystal-flower-silver-and-gold-with-pearls",
    mainImageIndex: 0,
    detailProductSlug: "crystal-flower-silver-and-gold-with-pearls",
    detailImageIndex: 1,
    enabled: true,
    kind: "signup",
  },
  {
    id: "collections",
    eyebrow: "Finest Jewelry",
    headingLine1: "Elegant Jewelry",
    headingLine2: "Collections",
    ctaLabel: "Explore Collections",
    ctaHref: "/shop",
    mainProductSlug: "synthetic-pearl-necklace",
    mainImageIndex: 0,
    detailProductSlug: "abalone-seashell-mother-of-pearl-necklace",
    detailImageIndex: 0,
    enabled: true,
    kind: "standard",
  },
  {
    id: "handmade",
    eyebrow: "Handcrafted Jewelry",
    headingLine1: "Exquisite Designs",
    headingLine2: "For Every Occasion",
    ctaLabel: "Discover Now",
    ctaHref: "/category/handmade",
    mainProductSlug: "pearl-heart-beaded-handmade-bracelet",
    mainImageIndex: 0,
    detailProductSlug: "pearl-beaded-handmade-bracelet",
    detailImageIndex: 0,
    enabled: true,
    kind: "standard",
  },
  {
    id: "statement",
    eyebrow: "Statement Pieces",
    headingLine1: "Bold Statement",
    headingLine2: "To Stand Out",
    ctaLabel: "Shop Jewelry",
    ctaHref: "/category/jewelry",
    mainProductSlug: "real-stone-7-layered-rani-haar-set-with-pair-of-jhumki",
    mainImageIndex: 0,
    detailProductSlug: "real-stone-7-layered-rani-haar-set-with-pair-of-jhumki",
    detailImageIndex: 1,
    enabled: true,
    kind: "standard",
  },
  {
    id: "beads",
    eyebrow: "Craft & DIY Beads",
    headingLine1: "Vibrant Beads",
    headingLine2: "Endless Creations",
    ctaLabel: "Shop Beads",
    ctaHref: "/category/beads",
    mainProductSlug:
      "50pcs-glass-crackle-beads-70-plus-colors-of-8mm-round-shape-beads-superior-eye-catching-glitter-shine-multicolor-mix-for-jewelry-making",
    mainImageIndex: 0,
    detailProductSlug:
      "50pcs-glass-crackle-beads-70-plus-colors-of-8mm-round-shape-beads-superior-eye-catching-glitter-shine-multicolor-mix-for-jewelry-making",
    detailImageIndex: 1,
    enabled: true,
    kind: "standard",
  },
  {
    id: "traditional",
    eyebrow: "Traditional Charm",
    headingLine1: "Timeless Sets",
    headingLine2: "Crafted to Shine",
    ctaLabel: "Shop Jewelry Sets",
    ctaHref: "/category/jewelry-sets",
    mainProductSlug:
      "afghani-jewelry-set-colorful-handmade-gold-plated-necklace-earrings-with-or-without-tikka-for-women-traditional-set",
    mainImageIndex: 0,
    detailProductSlug: "handmade-synthetic-stone-jhumka-earrings",
    detailImageIndex: 0,
    enabled: true,
    kind: "standard",
  },
  {
    id: "bangles",
    eyebrow: "Festive Bangles",
    headingLine1: "Golden Bangles",
    headingLine2: "For Every Festivity",
    ctaLabel: "Shop Bangles",
    ctaHref: "/category/jewelry-bangles",
    mainProductSlug:
      "gold-silver-color-trendy-bangles-set-fancy-pakistani-wedding-mehndi-party-wear-jewelry",
    mainImageIndex: 0,
    detailProductSlug:
      "bangle-set-of-5-7-10-bangles-with-floral-charms-elegant-gold-silver-plated-stylish-trendy-bracelet-jewelry",
    detailImageIndex: 0,
    enabled: true,
    kind: "standard",
  },
  {
    id: "real-stone",
    eyebrow: "Natural & Stone",
    headingLine1: "Lustrous Stones",
    headingLine2: "Organic Elegance",
    ctaLabel: "Explore Real Stone",
    ctaHref: "/category/real-stone",
    mainProductSlug: "synthetic-stone-pendant-with-chain-and-pearls",
    mainImageIndex: 0,
    detailProductSlug: "synthetic-stone-pendant-with-chain-and-pearls",
    detailImageIndex: 1,
    enabled: true,
    kind: "standard",
  },
];

export function mergeHeroSlidesConfig(raw: unknown): HeroSlideConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HERO_SLIDES;
  }

  const normalized: HeroSlideConfig[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Partial<HeroSlideConfig>;
    const mainSlug = String(obj.mainProductSlug ?? "").trim();
    if (!mainSlug) continue;

    const kind: HeroSlideKind =
      obj.kind === "store_sale" || obj.kind === "signup" ? obj.kind : "standard";

    normalized.push({
      id: String(obj.id ?? `slide-${i + 1}`).trim() || `slide-${i + 1}`,
      eyebrow: String(obj.eyebrow ?? "").trim(),
      headingLine1: String(obj.headingLine1 ?? "").trim(),
      headingLine2: String(obj.headingLine2 ?? "").trim(),
      ctaLabel: String(obj.ctaLabel ?? "Shop Now").trim() || "Shop Now",
      ctaHref: String(obj.ctaHref ?? "/shop").trim() || "/shop",
      mainProductSlug: mainSlug,
      mainImageIndex: Math.max(0, Math.trunc(Number(obj.mainImageIndex) || 0)),
      detailProductSlug: String(obj.detailProductSlug ?? mainSlug).trim() || mainSlug,
      detailImageIndex: Math.max(0, Math.trunc(Number(obj.detailImageIndex) || 0)),
      enabled: obj.enabled !== false,
      kind,
    });
  }

  return normalized.length > 0 ? normalized : DEFAULT_HERO_SLIDES;
}
