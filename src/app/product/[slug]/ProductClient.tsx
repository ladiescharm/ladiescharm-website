"use client";
import { formatPrice, isNewArrival, formatCompactCount, MULTICOLOR_SWATCH } from "@/lib/utils";
import { compareColorOptions, isMulticolorHex } from "@/lib/colors";
import { getSaleUnitPrice, formatSalePercent } from "@/lib/item-pricing";
import { cn } from "cn";
import { useCallback, useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductImage } from "@/components/ui/ProductImage";
import Autoplay from "embla-carousel-autoplay";
import { makeCartItemId, useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import type { ProductCardData } from "@/lib/product-card";
import { ProductCard } from "@/components/ui/ProductCard";
import { AdminProductEditLink } from "@/components/ui/AdminProductEditLink";
import { AdminInstagramCardLink } from "@/components/ui/AdminInstagramCardLink";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { TagChip } from "@/components/ui/TagChip";
import { differentiatingLabel } from "@/lib/variant-tags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import type { Product, Category, SelectedCustomizations, ProductVariant } from "@/lib/types";
import type { ProductReview, ReviewSummary } from "@/lib/data/reviews";
import { ProductReviews } from "./ProductReviews";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import {
  ChevronRight,
  ChevronLeft,
  ShoppingBag,
  Truck,
  Shield,
  RotateCcw,
  Heart,
  Ruler,
  Weight,
  Share2,
  ExternalLink,
  Zap,
} from "lucide-react";

// Natural sort: "10" sorts before "2", plain text stays alphabetical.
const VALUE_SORTER = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

// A gallery block = one distinct image set. Variants whose image lists are
// identical collapse into a single block; `allValues` holds every option
// value (per image-relevant type) the merged members use, so the slideshow
// can label them comma-separated ("3, 4") without losing selection matching.
interface VariantBlock {
  key: string;
  allValues: Record<string, string[]>;
  label: string;
  images: string[];
  startIndex: number;
}

interface ProductClientProps {
  product: Product;
  relatedProducts: ProductCardData[];
  coverPreview?: string;
  relatedReviewSummaries?: Map<number, { average: number; count: number }>;
  categories: Category[];
  reviews: ProductReview[];
  reviewSummary: ReviewSummary;
  isLoggedIn: boolean;
  myReview: { id: number; status: string } | null;
  hasPurchased: boolean;
  showReviews?: boolean;
  /** Admin preview: drop the storefront max-width/px gutters so the preview bleeds edge to edge. */
  wide?: boolean;
  /** Storewide sale percent (from getLiveStoreSale) — drives the discount chip. */
  salePercent?: number;
  /** Optional pre-selected color name from ?color=... query param. */
  initialColor?: string;
}

type OptionAvailability = "available" | "out-of-stock" | "no-combo";

// Once an option group (colors, sizes, etc.) has more choices than this,
// the pill row gets capped to a fixed height and becomes a scroll box
// instead of wrapping onto an ever-taller block of rows.
const MANY_OPTIONS_THRESHOLD = 8;

export function ProductClient({ product, coverPreview, relatedProducts, relatedReviewSummaries, categories, reviews, reviewSummary, isLoggedIn, myReview, hasPurchased, showReviews = true, wide = false, salePercent, initialColor }: ProductClientProps) {
  const router = useRouter();
  const { addItem } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const [quantity, setQuantity] = useState(1);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const isDescriptionLong = (product.product_description?.length ?? 0) > 240;

  // ─── Default selection: initialColor match if provided, else cheapest AVAILABLE variant ───
  const defaultVariant = useMemo(() => {
    if (!product.variants || product.variants.length === 0) return null;
    if (initialColor) {
      const normalized = initialColor.trim().toLowerCase();
      const colorMatches = product.variants.filter((v) =>
        Object.entries(v.options).some(
          ([k, val]) => k.toLowerCase() === "color" && val.trim().toLowerCase() === normalized
        )
      );
      if (colorMatches.length > 0) {
        const sellableColor = colorMatches.filter((v) => v.stock > 0);
        const colorPool = sellableColor.length > 0 ? sellableColor : colorMatches;
        return colorPool.reduce(
          (best, v) => (v.price < best.price ? v : best),
          colorPool[0]
        );
      }
    }
    const sellable = product.variants.filter((v) => v.stock > 0);
    const pool = sellable.length > 0 ? sellable : product.variants;
    return pool.reduce((best, v) => {
      const vPrice = v.price;
      const bestPrice = best.price;
      return vPrice < bestPrice ? v : best;
    }, pool[0]);
  }, [product.variants, initialColor]);

  const baseImages = useMemo(
    () => (product.images && product.images.length > 0 ? product.images : []),
    [product.images]
  );

  // Which customization "types" (color/size/material) are flagged as having
  // images — mirrors product_options.has_images on the admin side. A group
  // like Size normally stays out of this list.
  const imageOptionTypes = useMemo(
    () => product.customizations.filter((c) => c.hasImages).map((c) => c.type as string),
    [product.customizations]
  );

  // Option-value buttons read in a fixed order, regardless of DB insertion
  // order: colors as a spectrum (see compareColorOptions), sizes/materials
  // alphabetically ("10" before "2").
  const orderedCustomizations = useMemo(
    () =>
      product.customizations.map((custom) => ({
        ...custom,
        options: custom.options
          .slice()
          .sort(
            custom.type === "color"
              ? compareColorOptions
              : (a, b) => VALUE_SORTER(a.value, b.value)
          ),
      })),
    [product.customizations]
  );

  const optionOrder = useMemo(() => {
    const slots = new Map<string, number>();
    for (const custom of orderedCustomizations) {
      custom.options.forEach((o, i) => {
        if (!slots.has(o.value)) slots.set(o.value, i);
      });
    }
    return slots;
  }, [orderedCustomizations]);

  const variantBlocks = useMemo(() => {
    if (!product.variants || product.variants.length === 0 || imageOptionTypes.length === 0) {
      return [];
    }
    const byImages = new Map<string, ProductVariant[]>();
    for (const variant of product.variants) {
      if (!variant.images || variant.images.length === 0) continue;
      const imageKey = JSON.stringify(variant.images);
      const members = byImages.get(imageKey);
      if (members) members.push(variant);
      else byImages.set(imageKey, [variant]);
    }

    const blocks: VariantBlock[] = [];
    const slotOf = (value: string) => optionOrder.get(value) ?? Number.MAX_SAFE_INTEGER;
    const leadOf = (block: VariantBlock) => block.allValues.color?.[0] ?? Object.values(block.allValues)[0][0];

    for (const members of byImages.values()) {
      const allValues: Record<string, string[]> = {};
      for (const variant of members) {
        Object.entries(variant.options).forEach(([optKey, optValue]) => {
          const typeKey = optKey.toLowerCase();
          if (!imageOptionTypes.includes(typeKey)) return;
          if (!allValues[typeKey]) allValues[typeKey] = [];
          if (!allValues[typeKey].includes(optValue)) allValues[typeKey].push(optValue);
        });
      }
      const types = Object.keys(allValues);
      if (types.length === 0) continue;

      for (const t of types) allValues[t].sort((a, b) => slotOf(a) - slotOf(b));
      const label = types.map((t) => allValues[t].join(", ")).join(" / ");

      blocks.push({
        key: JSON.stringify(members[0].images),
        allValues,
        label,
        images: members[0].images,
        startIndex: 0,
      });
    }

    blocks.sort((a, b) => slotOf(leadOf(a)) - slotOf(leadOf(b)));

    let runningIndex = baseImages.length;
    for (const block of blocks) {
      block.startIndex = runningIndex;
      runningIndex += block.images.length;
    }
    return blocks;
  }, [product.variants, imageOptionTypes, baseImages.length, optionOrder]);

  const allVariantImages = useMemo(
    () => variantBlocks.flatMap((b) => b.images),
    [variantBlocks]
  );

  const galleryImages = useMemo(
    () => [...baseImages, ...allVariantImages],
    [baseImages, allVariantImages]
  );

  const initialHeroIndex = useMemo(() => {
    if (!initialColor || !defaultVariant?.images?.[0]) return 0;
    const idx = galleryImages.indexOf(defaultVariant.images[0]);
    return idx >= 0 ? idx : 0;
  }, [initialColor, defaultVariant, galleryImages]);

  const [heroIndex, setHeroIndex] = useState(initialHeroIndex);

  const [customizations, setCustomizations] = useState<SelectedCustomizations>(() => {
    if (!defaultVariant) return {};
    // Derive customizations from the default variant's own options so the
    // buttons visually reflect a REAL, resolved variant on first paint.
    const derived: SelectedCustomizations = {};
    Object.entries(defaultVariant.options).forEach(([key, value]) => {
      derived[key.toLowerCase() as keyof SelectedCustomizations] = value;
    });
    return derived;
  });
  const [specialNote, setSpecialNote] = useState("");
  const isWishlisted = isInWishlist(product.id);

  // Lightbox: separate open/index/zoom state so it can be opened from any
  // thumbnail regardless of what's currently the hero.
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // True when the confirm dialog was opened by Buy Now rather than Add to Cart.
  const [buyNow, setBuyNow] = useState(false);

  const galleryRef = useRef<HTMLDivElement>(null);
  const variantImagesRef = useRef<HTMLDivElement>(null);

  // ─── Resolve the active variant from the current selection each render ───
  // Derived, not state, so option clicks flow straight through customizations
  // without an effect. Falls back to the cheapest default while the current
  // combo matches no variant (e.g. mid-way through picking options).
  const matchingVariant =
    defaultVariant && product.variants?.length
      ? product.variants.find((v) =>
        Object.entries(v.options).every(([key, value]) => {
          const typeKey = key.toLowerCase();
          if (customizations[typeKey as keyof SelectedCustomizations]) {
            return customizations[typeKey as keyof SelectedCustomizations] === value;
          }
          return true;
        })
      )
      : null;
  const activeVariant = matchingVariant ?? defaultVariant;

  // ─── Cross-option availability: does a combo exist, and if so is it enabled? ───
  // Recomputed on every render since `customizations` changes on every click —
  // this is intentionally live, not memoized against a stale selection.
  const getOptionAvailability = (
    type: string,
    value: string
  ): OptionAvailability => {
    if (!product.variants || product.variants.length === 0) return "available";

    const typeKey = type.toLowerCase();

    const candidates = product.variants.filter((v) => {
      return Object.entries(v.options).every(([optKey, optValue]) => {
        const optTypeKey = optKey.toLowerCase();
        if (optTypeKey === typeKey) return true; // ignore the type we're testing
        const selected = customizations[optTypeKey as keyof SelectedCustomizations];
        if (!selected) return true; // other type not yet chosen, don't constrain
        return selected === optValue;
      });
    });

    const match = candidates.find((v) => {
      const entry = Object.entries(v.options).find(
        ([optKey]) => optKey.toLowerCase() === typeKey
      );
      return entry?.[1] === value;
    });

    if (!match) return "no-combo";
    if (match.stock < 1) return "out-of-stock";
    return "available";
  };

  const category = categories.find((c) => c.id === product.category_id);
  const parentCategory = category?.parent_id
    ? categories.find((c) => c.id === category.parent_id)
    : undefined;

  const currentPrice = activeVariant ? activeVariant.price : product.price;
  const currentStock = activeVariant ? activeVariant.stock : product.stockQuantity;

  // Stock count is never shown to the customer directly — the only place a
  // number appears is the low-stock warning below, and only once stock has
  // actually dropped to a scarce level.
  const LOW_STOCK_THRESHOLD = 5;
  const isOutOfStock = currentStock < 1;
  const isLowStock = currentStock > 0 && currentStock <= LOW_STOCK_THRESHOLD;

  // Quantity never exceeds the current stock — derived during render (the
  // +/- buttons already clamp state; this only corrects it when the variant's
  // stock changes, e.g. after switching variants).
  const effectiveQuantity = currentStock > 0 ? Math.min(quantity, currentStock) : quantity;

  // Same charm-rounded sale price the cards, cart, checkout and server use.
  const salePriceForCurrent =
    (salePercent ?? 0) > 0 ? getSaleUnitPrice(currentPrice, salePercent!) : currentPrice;
  const hasSale = salePriceForCurrent < currentPrice;
  const discountPercent = hasSale ? formatSalePercent(salePercent!) : "";
  const displayPrice = hasSale ? salePriceForCurrent : currentPrice;

  // Dimensions/weight: prefer the active variant's own numbers when the product
  // is flagged as having variant-level dimensions and a variant is selected.
  const useVariantDimensions = product.dimensions_at_variant_level && activeVariant;
  const displayWeight = useVariantDimensions ? activeVariant.weight : product.weight;
  const displayWeightUnit = useVariantDimensions ? activeVariant.weight_unit : product.weight_unit;
  const displayLength = useVariantDimensions ? activeVariant.length : product.length;
  const displayWidth = useVariantDimensions ? activeVariant.width : product.width;
  const displayHeight = useVariantDimensions ? activeVariant.height : product.height;
  const displayDimensionUnit = useVariantDimensions ? activeVariant.dimension_unit : product.dimension_unit;

  const hasWeight = displayWeight !== null && displayWeight !== undefined;
  const hasFullDimensions =
    displayLength !== null && displayLength !== undefined &&
    displayWidth !== null && displayWidth !== undefined &&
    displayHeight !== null && displayHeight !== undefined;
  const hasSpecs = hasWeight || hasFullDimensions;

  // Which block (if any) the current heroIndex falls inside — used both for
  // the on-image overlay and to know if we've crossed INTO a new block, since
  // only crossing the boundary (landing on startIndex) should fire selection.
  const activeBlock = useMemo(() => {
    return variantBlocks.find(
      (b) => heroIndex >= b.startIndex && heroIndex < b.startIndex + b.images.length
    );
  }, [variantBlocks, heroIndex]);

  // Is the block currently showing in the hero out of stock in combination
  // with whatever else is currently selected? Surfaced directly on the
  // variant-info badge so it's never a surprise once they get to checkout.
  // Merged blocks check the currently-selected member if there is one,
  // otherwise the first member.
  const isActiveBlockOutOfStock = activeBlock
    ? Object.entries(activeBlock.allValues).some(([type, values]) => {
      const selected = customizations[type as keyof SelectedCustomizations];
      const value = selected && values.includes(selected) ? selected : values[0];
      return getOptionAvailability(type, value) === "out-of-stock";
    })
    : false;

  const heroImage = galleryImages[heroIndex] ?? galleryImages[0];
  // Reuse the listing cover for display, retaining originals for tags and zoom.
  const displayedHero = heroIndex === 0 && coverPreview ? coverPreview : heroImage;

  // Differentiation markers: every variant tagged on the current photo shows
  // its own marker, so all the options sharing this picture are visible at
  // once. Only the variant-image part of the gallery (after the product-level
  // photos) is tagged. Labels are the value(s) that distinguish each variant
  // from the others using the photo.
  const heroTags = useMemo(() => {
    if (!heroImage || heroIndex < baseImages.length) return [];
    const photoVariants = product.variants.filter((v) => v.images.includes(heroImage));
    const siblings = photoVariants.map((v) => v.options);
    return photoVariants
      .filter((v) => v.imageTags?.[heroImage])
      .map((v) => ({
        key: v.id,
        label: differentiatingLabel(v.options, siblings),
        point: v.imageTags![heroImage],
      }));
  }, [heroImage, heroIndex, baseImages.length, product.variants]);

  // Dynamic aspect ratio: read the natural dimensions of whichever image
  // is currently showing so the container never crops non-square photos.
  const [heroAspect, setHeroAspect] = useState("4 / 3");
  useEffect(() => {
    if (!displayedHero) return;
    const img = document.createElement("img");
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) {
        setHeroAspect(`${img.naturalWidth} / ${img.naturalHeight}`);
      }
    };
    img.src = displayedHero;
    return () => { img.onload = null; };
  }, [displayedHero]);

  // ─── Embla-backed hero carousel ───
  // Replaces the old hand-rolled heroIndex/setInterval pair. `mainApi` is the
  // single source of truth for which slide is showing — thumbnail clicks,
  // customization picks, and autoplay all move it via `scrollTo`, and this
  // component just listens for "select" to keep heroIndex/customizations in
  // sync, rather than driving the index itself.
  const [mainApi, setMainApi] = useState<CarouselApi>();
  // Removing a plugin reinitializes Embla at startIndex, undoing the first
  // manual navigation. Keep it mounted and only start it until interaction.
  const carouselPlugins = useMemo(
    () => [Autoplay({ delay: 5000, stopOnInteraction: true, playOnInit: false })],
    []
  );
  const userInteracted = useRef(Boolean(initialColor && initialHeroIndex > 0));
  const stopAutoScroll = useCallback(() => {
    userInteracted.current = true;
    mainApi?.plugins().autoplay?.stop();
  }, [mainApi]);

  useEffect(() => {
    if (!mainApi) return;

    const onSelect = () => {
      const newIndex = mainApi.selectedScrollSnap();
      setHeroIndex(newIndex);

      // Match ANY image inside the block's range, not just its startIndex —
      // otherwise landing on the 2nd/3rd/etc. photo of a variant (via a
      // thumbnail click, an arrow, or autoplay stepping through) never set
      // the corresponding customization, only the block's very first image did.
      const enteredBlock = variantBlocks.find(
        (b) => newIndex >= b.startIndex && newIndex < b.startIndex + b.images.length
      );
      if (enteredBlock && Object.keys(enteredBlock.allValues).length > 0) {
        setCustomizations((prev) => {
          // Merged blocks hold several values per type — keep an already-made
          // pick when it's one of them (e.g. user chose "4" on a "3, 4" block).
          const alreadyMatches = Object.entries(enteredBlock.allValues).every(
            ([t, candidates]) =>
              typeof prev[t as keyof SelectedCustomizations] === "string" &&
              candidates.includes(prev[t as keyof SelectedCustomizations] as string)
          );
          if (alreadyMatches) return prev;
          const next: Record<string, string> = {};
          for (const [t, candidates] of Object.entries(enteredBlock.allValues)) {
            next[t] = candidates[0];
          }
          return { ...prev, ...next };
        });
      }
    };

    const startAutoplay = () => {
      if (!userInteracted.current && mainApi.scrollSnapList().length > 1) {
        mainApi.plugins().autoplay?.play();
      }
    };
    startAutoplay();
    mainApi.on("reInit", startAutoplay);
    mainApi.on("select", onSelect);
    mainApi.on("pointerDown", stopAutoScroll);
    return () => {
      mainApi.off("reInit", startAutoplay);
      mainApi.off("select", onSelect);
      mainApi.off("pointerDown", stopAutoScroll);
    };
  }, [mainApi, variantBlocks, stopAutoScroll]);

  const handleSelectCustomization = (type: string, value: string) => {
    stopAutoScroll();
    const key = type.toLowerCase() as keyof SelectedCustomizations;
    setCustomizations((prev) => ({ ...prev, [key]: value }));

    // If this selection has its own image block, jump the hero there.
    const block = variantBlocks.find((b) => b.allValues[type.toLowerCase()]?.includes(value));
    if (block) {
      mainApi?.scrollTo(block.startIndex);
    }
  };

  // Thumbnail click: moves the main hero image to this index — that hero
  // box IS the "bigger box." There's no intermediate overlay state anymore,
  // just the hero on the page and the one true popup (the fullscreen lightbox).
  const handleThumbnailClick = (index: number) => {
    stopAutoScroll();
    mainApi?.scrollTo(index);
  };

  // Manual left/right arrows on the hero image itself — same "user took the
  // wheel" treatment as a thumbnail click, so autoplay stops here too.
  const handleHeroPrev = () => {
    stopAutoScroll();
    mainApi?.scrollPrev();
  };

  const handleHeroNext = () => {
    stopAutoScroll();
    mainApi?.scrollNext();
  };

  const openLightbox = (index: number) => {
    stopAutoScroll();
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
  };

  const lightboxImages = galleryImages;
  const goToPrevImage = () => {
    setLightboxIndex((prev) => (prev === 0 ? lightboxImages.length - 1 : prev - 1));
  };
  const goToNextImage = () => {
    setLightboxIndex((prev) => (prev === lightboxImages.length - 1 ? 0 : prev + 1));
  };

  // Add-to-cart now pauses on a confirmation popup showing exactly which
  // variant is about to be added and its stock, with a way back to change
  // the selection before committing. Validation stays up front so the dialog
  // only ever opens with a valid pick. `directCheckout` = the shopper pressed
  // Buy Now, so confirming adds and jumps straight to checkout.
  const openCartConfirm = (directCheckout = false) => {
    const missingRequired = product.customizations
      .filter((c) => c.isRequired)
      .find((c) => !customizations[c.type as keyof SelectedCustomizations]);

    if (missingRequired) {
      alert(`Please select a ${missingRequired.label}`);
      return;
    }

    if (currentStock < quantity) {
      alert("Sorry, we don't have enough stock for that quantity. Please lower the quantity or pick a different option.");
      return;
    }

    setBuyNow(directCheckout);
    setConfirmOpen(true);
  };

  const confirmAddToCart = () => {
    setConfirmOpen(false);
    const variantId = activeVariant?.id ?? null;
    // Buy Now goes straight to checkout, so the drawer stays closed and only
    // this line is forwarded as selected — everything else stays in the cart
    // but unchecked.
    addItem(product, variantId, effectiveQuantity, specialNote, customizations, {
      openDrawer: !buyNow,
    });
    if (buyNow) {
      router.push(
        `/checkout?items=${encodeURIComponent(makeCartItemId(product.id, variantId))}`
      );
    }
  };

  const selectedCustomizationsForDisplay = product.customizations.filter((c) =>
    customizations[c.type as keyof SelectedCustomizations]
  );

  // Share modal — opens a dialog with social media links and clipboard copy.
  const getShareUrl = () => typeof window !== "undefined" ? window.location.href : "";
  const getShareText = () => `Check out ${product.name} on Ladies Charm`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(getShareUrl());
      toast.success("Link copied to clipboard");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-6 lg:pb-0">
      {/* Breadcrumb */}
      <div className="bg-secondary/50 border-b border-border/50">
        <div className={cn("px-4 sm:px-6 lg:px-8 py-3", !wide && "max-w-7xl mx-auto")}>
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground overflow-x-auto whitespace-nowrap scrollbar-none">
            <Link href="/" className="hover:text-primary transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3 shrink-0" />
            {parentCategory && (
              <>
                <Link
                  href={`/category/${parentCategory.slug}`}
                  className="hover:text-primary transition-colors"
                >
                  {parentCategory.name}
                </Link>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </>
            )}
            {category && (
              <>
                <Link
                  href={`/category/${category.slug}`}
                  className="hover:text-primary transition-colors"
                >
                  {category.name}
                </Link>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </>
            )}
            <span className="text-foreground font-medium truncate max-w-50">
              {product.name}
            </span>
          </nav>
        </div>
      </div>

      <div className={cn("px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-12", !wide && "max-w-7xl mx-auto")}>
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-12">
          {/* Left: Product Image Gallery — product images first, variant images appended */}
          <div className="min-w-0">
            <div
              className="group relative rounded-2xl overflow-hidden bg-linear-to-br from-muted via-secondary to-muted/60 hero-gallery"
              style={{ aspectRatio: heroAspect }}
              onClick={() => {
                if (!heroImage) return;
                // One click, straight to the one true popup — the fullscreen
                // lightbox below. No intermediate overlay state anymore.
                openLightbox(heroIndex);
              }}
              role="button"
              tabIndex={heroImage ? 0 : -1}
              aria-label="Click to view full image"
              onKeyDown={(e) => {
                if (!heroImage) return;
                if (e.key === "Enter" || e.key === " ") {
                  openLightbox(heroIndex);
                }
              }}
            >
              {galleryImages.length > 0 ? (
                <Carousel
                  key={galleryImages.length}
                  setApi={setMainApi}
                  opts={{ loop: true, startIndex: initialHeroIndex }}
                  plugins={carouselPlugins}
                  className="w-full h-full"
                >
                  <CarouselContent className="ml-0 h-full">
                    {galleryImages.map((img, idx) => (
                      <CarouselItem key={idx} className="pl-0 h-full relative">
                        {/* Keep all Embla slots, mounting only the active image
                            and its two neighbors, including across the loop. */}
                        {(Math.abs(idx - heroIndex) <= 1 || Math.abs(idx - heroIndex) === galleryImages.length - 1) && (
                          <ProductImage
                            src={idx === 0 && coverPreview ? coverPreview : img}
                            alt={product.name}
                            fill
                            preload={idx === initialHeroIndex}
                            fetchPriority={idx === heroIndex ? "high" : "low"}
                            sizes="(min-width: 1024px) 50vw, 100vw"
                            draggable={false}
                            className="object-cover"
                          />
                        )}
                      </CarouselItem>
                    ))}
                  </CarouselContent>
                </Carousel>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-heading text-8xl text-primary/20 select-none">
                    {product.name.charAt(0)}
                  </span>
                </div>
              )}

              {/* Differentiation markers: the admin tagged this photo to show
                  where each variant appears. heroAspect matches the natural
                  image ratio, so tag fractions map 1:1 to pixels. Fade the
                  wrapper once on page load, not per slide — otherwise the
                  tags replay their animation on every autoplay/thumb swipe. */}
              <div className="absolute inset-0 animate-fade-in">
                {heroTags.map((tag) => (
                  <TagChip
                    key={tag.key}
                    label={tag.label}
                    className="z-5 pointer-events-none"
                    style={{
                      left: `${tag.point.x * 100}%`,
                      top: `${tag.point.y * 100}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  />
                ))}
              </div>

              {/* Variant info badge, bottom-right of the hero image — shown
                  whenever the current hero image belongs to a variant's block.
                  This fires both while autoplay is cycling through blocks on
                  its own (default behaviour) and right after a manual pick
                  jumps the hero into that block, so it doubles as the "which
                  variant am I looking at" hint in either case. */}
              {activeBlock && (
                <div className="absolute bottom-2 right-2 max-w-[70%] bg-overlay/60 sm:bg-overlay/30 sm:backdrop-blur-sm rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-right">
                  <p className="text-overlay-foreground text-xs sm:text-sm font-medium truncate">{activeBlock.label}</p>
                  {isActiveBlockOutOfStock ? (
                    <p className="text-primary text-[10px] sm:text-xs font-semibold">Out of Stock</p>
                  ) : (
                    <p className="text-overlay-foreground/80 text-[10px] sm:text-xs">{formatPrice(displayPrice)}</p>
                  )}
                </div>
              )}

              {/* Manual prev/next arrows on the hero image — always available,
                  not just inside the fullscreen lightbox. Any click here is a
                  manual navigation, so it stops autoplay same as a thumbnail
                  click would. */}
              {galleryImages.length > 1 && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleHeroPrev();
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-card/80 hover:bg-card flex items-center justify-center transition-colors shadow-sm z-10"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-foreground" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleHeroNext();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-card/80 hover:bg-card flex items-center justify-center transition-colors shadow-sm z-10"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-foreground" />
                  </button>
                </>
              )}

              {/* Badges */}
              <div className="absolute top-3 left-3 sm:top-4 sm:left-4 flex flex-col gap-1.5 sm:gap-2">
                {isNewArrival(product.created_at) && (
                  <Badge className="bg-primary-strong text-primary-strong-foreground border-0 text-[10px] sm:text-xs">
                    New
                  </Badge>
                )}
                {hasSale && (
                  <Badge className="bg-primary text-primary-foreground border-0 text-[10px] sm:text-xs">
                    -{discountPercent}% Off
                  </Badge>
                )}
              </div>

              {/* Share + Wishlist + Edit (admin) */}
              <div className="absolute top-2 right-2 flex items-center gap-2">
                <AdminProductEditLink
                  productId={product.id}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors"
                />
                <AdminInstagramCardLink
                  productId={product.id}
                  productName={product.name}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors"
                />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShareOpen(true);
                  }}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors"
                  aria-label="Share this product"
                >
                  <Share2 className="w-4 h-4 sm:w-5 sm:h-5 text-foreground/50" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWishlist(product);
                  }}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors"
                  aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                  aria-pressed={isWishlisted}
                >
                  <Heart
                    className={`w-4 h-4 sm:w-5 sm:h-5 ${isWishlisted
                      ? "fill-primary text-primary"
                      : "text-foreground/50"
                      }`}
                  />
                </button>
              </div>
            </div>

            {/* Thumbnail strip: [product images][divider][every variant block, in order] */}
            {galleryImages.length > 1 && (
              <div ref={galleryRef} className="flex items-start mt-3 overflow-x-auto gap-1.5">
                {baseImages.map((img, idx) => (
                  <button
                    key={`base-${idx}`}
                    onClick={() => handleThumbnailClick(idx)}
                    className={`group relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg mt-1.5 overflow-hidden border-2 transition-colors ${heroIndex === idx
                      ? "border-primary"
                      : "border-border/50 hover:border-primary/50"
                      }`}
                    aria-label={`Product image ${idx + 1}`}
                    aria-current={heroIndex === idx}
                  >
                    <ProductImage src={idx === 0 && coverPreview ? coverPreview : img} alt="" fill sizes="64px" fetchPriority="low" className="object-cover" />
                  </button>
                ))}

                {variantBlocks.length > 0 && (
                  <>
                    <div className="w-px self-stretch shrink-0 bg-border/70 my-2 ml-1.5" aria-hidden="true" />
                    {variantBlocks.map((blockItem, blockIdx) => {
                      const isFirstBlockInView =
                        blockIdx === 0; // used only to decide whether this block gets the scroll-anchor ref

                      // Persistent hint: does this block match what's actually
                      // SELECTED right now (via customizations), independent of
                      // which image happens to be showing in the hero. This is
                      // what keeps telling the user "these are your variant's
                      // photos" even after they've arrowed/scrolled away to look
                      // at something else.
                      const isSelectedBlock = Object.entries(blockItem.allValues).every(
                        ([t, candidates]) =>
                          typeof customizations[t as keyof SelectedCustomizations] === "string" &&
                          candidates.includes(customizations[t as keyof SelectedCustomizations] as string)
                      );
                      // Separately: is this the block currently showing in the
                      // hero right now (relevant while autoplay is cycling
                      // through every block, selected or not).
                      const isCurrentlyViewedBlock = activeBlock?.key === blockItem.key;

                      return (
                        <div
                          key={blockItem.key}
                          style={{
                            width: `calc(${blockItem.images.length} * var(--thumb-w) + ${blockItem.images.length - 1} * 0.375rem + 0.75rem)`,
                          }}
                          className={`[--thumb-w:3.5rem] sm:[--thumb-w:4rem] flex flex-col gap-1 shrink-0 rounded-xl pt-1.5 px-1.5 pb-1.5 transition-colors ${isSelectedBlock
                            ? "bg-primary/5 ring-1 ring-inset ring-border"
                            : "ring-0"
                            }`}
                        >
                          <div
                            ref={isFirstBlockInView ? variantImagesRef : undefined}
                            className="flex gap-1.5"
                          >
                            {blockItem.images.map((img, imgIdx) => {
                              const galleryIdx = blockItem.startIndex + imgIdx;
                              return (
                                <button
                                  key={`${blockItem.key}-${imgIdx}`}
                                  onClick={() => handleThumbnailClick(galleryIdx)}
                                  className={`group relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden border-2 transition-colors ${heroIndex === galleryIdx
                                    ? "border-primary"
                                    : isSelectedBlock
                                      ? "border-primary/50 hover:border-primary"
                                      : isCurrentlyViewedBlock
                                        ? "border-primary/30 hover:border-primary/60"
                                        : "border-border/50 hover:border-primary/50"
                                    }`}
                                  aria-label={`${blockItem.label} image ${imgIdx + 1}`}
                                  aria-current={heroIndex === galleryIdx}
                                >
                                  <ProductImage src={img} alt="" fill sizes="64px" fetchPriority="low" className="object-cover" />
                                </button>
                              );
                            })}
                          </div>
                          {/* Persistent marker: which variant these thumbnails belong to.
                              Gets a checkmark + stronger colour once it's the
                              variant the user actually has selected. */}
                          <span
                            className={`block min-w-0 w-full truncate text-[10px] font-medium px-0.5 ${isSelectedBlock ? "text-primary" : "text-primary/80"
                              }`}
                          >
                            {blockItem.label}
                          </span>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Product Details */}
          <div className="flex flex-col">
            <div>
              {/* Category link */}
              {category && (
                <Link
                  href={`/category/${category.slug}`}
                  className="text-xs font-medium text-primary hover:text-accent-foreground transition-colors uppercase tracking-wider"
                >
                  {category.name}
                </Link>
              )}

              <h1 className="font-heading text-2xl lg:text-3xl font-bold text-foreground mt-2">
                {product.name}
              </h1>

              {/* Daraz listing link — only present for products imported from Daraz */}
              {product.daraz_id && (
                <a
                  href={`https://www.daraz.pk/products/i${product.daraz_id}.html`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary transition-colors mt-1.5"
                >
                  Open in Daraz
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              {/* Price */}
              <div className="flex items-center gap-3 mt-4">
                {hasSale && (
                  <span className="text-lg text-muted-foreground line-through">
                    {formatPrice(currentPrice)}
                  </span>
                )}
                <span className="text-2xl font-bold text-primary">
                  {formatPrice(displayPrice)}
                </span>
              </div>

              {product.salesCount > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatCompactCount(product.salesCount)} sold
                </p>
              )}
              {product.product_description && (
                <div className="mt-4">
                  <p
                    className={`text-sm text-foreground/70 leading-relaxed whitespace-pre-line ${isDescriptionExpanded ? "" : "line-clamp-4"
                      }`}
                  >
                    {product.product_description}
                  </p>
                  {isDescriptionLong && (
                    <button
                      type="button"
                      onClick={() => setIsDescriptionExpanded((v) => !v)}
                      className="mt-1.5 text-xs font-medium text-primary hover:text-accent-foreground transition-colors"
                    >
                      {isDescriptionExpanded ? "Show less" : "Read more"}
                    </button>
                  )}
                </div>
              )}

              {/* Highlights */}
              {product.highlights && (
                <ul className="mt-4 space-y-1.5">
                  {product.highlights
                    .split("\n")
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-foreground/80">
                        <span className="mt-2 w-1 h-1 rounded-full bg-primary shrink-0" />
                        {line}
                      </li>
                    ))}
                </ul>
              )}
            </div>

            <Separator className="my-6" />

            {/* ─── Customization Options ─── */}
            {product.customizations.length > 0 && (
              <div className="space-y-5">
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                  Customise Your Order
                </h3>

                {orderedCustomizations.map((custom) => (
                  <div key={custom.type}>
                    <label className="text-sm font-medium text-foreground flex items-center gap-1">
                      {custom.label}
                      {custom.isRequired && (
                        <span className="text-primary">*</span>
                      )}
                    </label>

                    {custom.type === "color" ? (
                      <div
                        className={`flex flex-wrap gap-2 mt-2 ${custom.options.length > MANY_OPTIONS_THRESHOLD
                          ? "max-h-44 overflow-y-auto content-start rounded-xl border border-border/50 p-2"
                          : ""
                          }`}
                      >
                        {custom.options.map((opt) => {
                          const availability = getOptionAvailability(custom.type, opt.value);
                          const isDisabled = availability === "no-combo";
                          const isOutOfStock = availability === "out-of-stock";
                          const isSelected = customizations.color === opt.value;
                          const isMulticolor = isMulticolorHex(opt.hex);

                          // The admin-picked hex is the swatch color. Values
                          // without one render a plain empty dot — no fallback.

                          return (
                            <div key={opt.value} className="flex w-14 flex-col items-center gap-1">
                              <button
                                disabled={isDisabled}
                                onClick={() => handleSelectCustomization(custom.type, opt.value)}
                                title={`${opt.label}${isOutOfStock ? " (Out of stock)" : ""}`}
                                aria-label={opt.label}
                                aria-pressed={isSelected}
                                className={`relative shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-all ${isDisabled
                                  ? "cursor-not-allowed"
                                  : isSelected
                                    ? "ring-2 ring-primary cursor-pointer"
                                    : "hover:ring-2 hover:ring-primary/40 cursor-pointer"
                                  }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-full shrink-0 bg-cover bg-center ${isOutOfStock ? "opacity-40 grayscale" : ""
                                    }`}
                                  style={
                                    isMulticolor
                                      ? { background: MULTICOLOR_SWATCH }
                                      : opt.hex
                                        ? { backgroundColor: opt.hex }
                                        : undefined
                                  }
                                />
                                {isOutOfStock && (
                                  <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <span className="w-[130%] h-px bg-foreground/50 rotate-45" />
                                  </span>
                                )}
                                {isSelected && isOutOfStock && (
                                  <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-semibold whitespace-nowrap text-foreground/50">
                                    Out of stock
                                  </span>
                                )}
                              </button>
                              <span className="max-w-14 truncate text-center text-[10px] leading-tight text-foreground/80">
                                {opt.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div
                        className={`flex flex-wrap gap-2 mt-2 ${custom.options.length > MANY_OPTIONS_THRESHOLD
                          ? "max-h-44 overflow-y-auto content-start rounded-xl border border-border/50 p-2"
                          : ""
                          }`}
                      >
                        {custom.options.map((opt) => {
                          const availability = getOptionAvailability(custom.type, opt.value);
                          const isDisabled = availability === "no-combo";
                          const isOutOfStock = availability === "out-of-stock";
                          const isSelected =
                            customizations[custom.type as keyof SelectedCustomizations] === opt.value;

                          return (
                            <button
                              key={opt.value}
                              disabled={isDisabled}
                              onClick={() => handleSelectCustomization(custom.type, opt.value)}
                              className={`px-4 py-2 rounded-lg border text-sm transition-all ${isDisabled
                                ? "border-border/50 text-foreground/30 cursor-not-allowed opacity-50"
                                : isSelected
                                  ? "border-primary bg-primary/5 text-foreground font-medium"
                                  : isOutOfStock
                                    ? "border-border/50 text-foreground/40 cursor-pointer hover:border-primary/40"
                                    : "border-border hover:border-primary/50 text-foreground/70"
                                }`}
                              title={isOutOfStock ? "Out of stock" : undefined}
                            >
                              {opt.label}
                              {isOutOfStock && (
                                <span className="ml-1 text-[10px] text-foreground/40">(Out of stock)</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}

                {/* Special Note */}
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Special Requests / Notes
                  </label>
                  <Textarea
                    placeholder="Any special preferences? Custom colour combinations, engraving text, packaging requests..."
                    value={specialNote}
                    onChange={(e) => setSpecialNote(e.target.value)}
                    className="mt-2 bg-card border-border resize-none focus:ring-primary/30 focus:border-primary"
                    rows={3}
                  />
                </div>

                <Separator className="my-2" />
              </div>
            )}

            {/* Quantity + Add to Cart — desktop only; on small screens this
                is replaced by the fixed bottom strip below instead. */}
            <div className="hidden lg:flex items-center gap-4 mt-4">
              <QuantityStepper
                value={effectiveQuantity}
                onChange={setQuantity}
                max={currentStock}
              />

              <ShimmerButton
                className="flex-1"
                onClick={() => openCartConfirm()}
                disabled={isOutOfStock}
              >
                <ShoppingBag className="w-4 h-4 mr-2" />
                {isOutOfStock
                  ? "Out of Stock"
                  : `Add to Cart — ${formatPrice(displayPrice * quantity)}`}
              </ShimmerButton>

              {/* Buy Now — same shimmer as Add to Cart, but jumps to checkout
                  after the confirmation instead of stopping there. */}
              <ShimmerButton
                className="shrink-0"
                variant="secondary"
                onClick={() => openCartConfirm(true)}
                disabled={isOutOfStock}
              >
                <Zap className="w-4 h-4 mr-2" />
                Buy Now
              </ShimmerButton>
            </div>

            {/* Low-stock warning — the only place a stock number is ever shown,
                and only once it's actually scarce. Full/general stock counts
                and SKU are never surfaced to the customer. Mobile gets its own
                copy inside the fixed bottom strip instead. */}
            {isLowStock && (
              <p className="hidden lg:block mt-2 text-xs font-medium text-primary">
                Only {currentStock} left in stock — order soon.
              </p>
            )}

            {/* Trust signals */}
            <div className="grid grid-cols-3 gap-3 mt-8">
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-secondary/50 text-center">
                <Truck className="w-5 h-5 text-primary" />
                <span className="text-[11px] text-foreground/70">
                  Nationwide Delivery
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-secondary/50 text-center">
                <Shield className="w-5 h-5 text-primary" />
                <span className="text-[11px] text-foreground/70">
                  100% Authentic
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-secondary/50 text-center">
                <RotateCcw className="w-5 h-5 text-primary" />
                <span className="text-[11px] text-foreground/70">
                  Easy Returns
                </span>
              </div>
            </div>

            {/* Package Dimensions & Weight */}
            {hasSpecs && (
              <div className="mt-6 p-4 rounded-xl bg-secondary/30 border border-border/50">
                <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-3">
                  Package Dimensions &amp; Weight
                  {product.dimensions_at_variant_level && activeVariant && (
                    <span className="ml-2 text-[10px] font-normal text-muted-foreground normal-case">
                      (for selected option)
                    </span>
                  )}
                </h3>
                <div className="flex flex-wrap gap-4">
                  {hasFullDimensions && (
                    <div className="flex items-center gap-2 text-sm text-foreground/80">
                      <Ruler className="w-4 h-4 text-primary" />
                      <span>
                        {displayLength} × {displayWidth} × {displayHeight} {displayDimensionUnit}
                        <span className="text-muted-foreground"> (L × W × H)</span>
                      </span>
                    </div>
                  )}
                  {hasWeight && (
                    <div className="flex items-center gap-2 text-sm text-foreground/80">
                      <Weight className="w-4 h-4 text-primary" />
                      <span>
                        {displayWeight} {displayWeightUnit}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tags */}
            {product.tags && product.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span className="font-medium">Tags:</span>
                {product.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 bg-muted/50 rounded-full text-foreground/60"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Reviews */}
        {showReviews && (
          <div style={{ contentVisibility: "auto", containIntrinsicSize: "0 400px" }}>
            <ProductReviews
              productId={product.id}
              productName={product.name}
              reviews={reviews}
              summary={reviewSummary}
              isLoggedIn={isLoggedIn}
              myReview={myReview}
              hasPurchased={hasPurchased}
            />
          </div>
        )}

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div style={{ contentVisibility: "auto", containIntrinsicSize: "0 500px" }}>
            <div className="mt-16">
              <h2 className="font-heading text-2xl font-bold text-foreground mb-8">
                You May Also Like
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
                {relatedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} salePercent={salePercent} reviewSummary={relatedReviewSummaries?.get(p.id)} />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sticky mobile Add to Cart strip — replaces the inline quantity/Add
          to Cart row on small screens. Sits just above the site's fixed
          bottom nav (h-16), so bottom-16 aligns it right on top of that. */}
      <div
        className="lg:hidden fixed bottom-16 inset-x-0 z-30 bg-background backdrop-blur-none sm:bg-background/95 sm:backdrop-blur-md border-t border-border/50 px-4 py-2.5 shadow-sticky-bar"
        style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-center gap-3">
          <QuantityStepper
            value={effectiveQuantity}
            onChange={setQuantity}
            max={currentStock}
            size="md"
          />

          <ShimmerButton
            className="flex-1 min-w-0"
            size="lg"
            onClick={() => openCartConfirm()}
            disabled={isOutOfStock}
          >
            <ShoppingBag className="w-3.5 h-3.5 mr-1.5 sm:w-4 sm:h-4 sm:mr-2" />
            {isOutOfStock ? (
              "Out of Stock"
            ) : (
              <>
                Add
                {/* Price needs room next to Buy Now — it comes back at sm+. */}
                <span className="hidden sm:inline"> — {formatPrice(displayPrice * quantity)}</span>
              </>
            )}
          </ShimmerButton>

          <ShimmerButton
            className="shrink-0"
            size="lg"
            variant="secondary"
            onClick={() => openCartConfirm(true)}
            disabled={isOutOfStock}
          >
            <Zap className="w-3.5 h-3.5 mr-1.5 sm:w-4 sm:h-4 sm:mr-2" />
            Buy Now
          </ShimmerButton>
        </div>

        {isLowStock && (
          <p className="mt-1.5 text-[11px] font-medium text-primary text-center">
            Only {currentStock} left in stock — order soon.
          </p>
        )}
      </div>

      {/* Zoomable image lightbox */}
      <ImageLightbox
        open={lightboxOpen}
        onClose={closeLightbox}
        src={lightboxImages[lightboxIndex]}
        alt={product.name}
        onPrev={lightboxImages.length > 1 ? goToPrevImage : undefined}
        onNext={lightboxImages.length > 1 ? goToNextImage : undefined}
      />

      {/* Add-to-cart confirmation — shows the exact variant + stock before
          committing. "Go back & change" closes it so the shopper can adjust
          the selection; only the confirm button actually adds to the cart. */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{buyNow ? "Confirm and buy now" : "Confirm your selection"}</DialogTitle>
            <DialogDescription>
              {buyNow
                ? "Review the variant — we'll take you straight to checkout."
                : "Review the variant before adding it to your cart."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 pt-1">
            {selectedCustomizationsForDisplay.map((c) => (
              <div key={c.type} className="flex items-center justify-between text-sm">
                <span className="text-foreground/60">{c.label}</span>
                <span className="font-medium text-foreground">
                  {customizations[c.type as keyof SelectedCustomizations]}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between text-sm">
              <span className="text-foreground/60">Quantity</span>
              <span className="font-medium text-foreground">{quantity}</span>
            </div>
            <div className="flex items-center justify-between text-sm border-t border-border/60 pt-2">
              <span className="text-foreground/60">Total</span>
              <span className="font-semibold text-foreground">{formatPrice(displayPrice * quantity)}</span>
            </div>
          </div>

          <div
            className={`rounded-lg px-3 py-2 text-xs font-medium ${isOutOfStock
              ? "bg-primary/10 text-primary"
              : isLowStock
                ? "bg-warning-soft text-warning"
                : "bg-success-soft text-success"
              }`}
          >
            {isOutOfStock
              ? "Out of stock — this selection is no longer available."
              : isLowStock
                ? `Only ${currentStock} left in stock.`
                : "In stock."}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
            >
              Go back & change
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={confirmAddToCart}
            >
              {buyNow ? (
                <Zap className="w-4 h-4 mr-2" />
              ) : (
                <ShoppingBag className="w-4 h-4 mr-2" />
              )}
              {buyNow ? "Buy Now" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Share modal */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Share this product</DialogTitle>
            <DialogDescription>Choose a platform to share</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 pt-1">
            {[
              {
                label: "Facebook",
                href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getShareUrl())}`,
                bg: "bg-facebook",
                icon: <svg className="w-5 h-5 fill-overlay-foreground" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>,
              },
              {
                label: "WhatsApp",
                href: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${getShareText()} ${getShareUrl()}`)}`,
                bg: "bg-whatsapp",
                icon: <svg className="w-5 h-5 fill-whatsapp-foreground" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>,
              },
              {
                label: "X",
                href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(getShareText())}&url=${encodeURIComponent(getShareUrl())}`,
                bg: "bg-foreground",
                icon: <svg className="w-5 h-5 fill-background" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>,
              },
              {
                label: "Pinterest",
                href: `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(getShareUrl())}&description=${encodeURIComponent(product.name)}`,
                bg: "bg-pinterest",
                icon: <svg className="w-5 h-5 fill-overlay-foreground" viewBox="0 0 24 24"><path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 01.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12.017 24c6.624 0 11.99-5.367 11.99-11.893A11.821 11.821 0 0012.017 0z" /></svg>,
              },
              {
                label: "Email",
                href: `mailto:?subject=${encodeURIComponent(product.name)}&body=${encodeURIComponent(`${getShareText()}\n\n${getShareUrl()}`)}`,
                bg: "bg-primary",
                icon: <svg className="w-5 h-5 fill-primary-foreground" viewBox="0 0 24 24"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" /></svg>,
              },
              {
                label: "Copy Link",
                onClick: handleCopyLink,
                bg: "bg-muted-foreground",
                icon: <svg className="w-5 h-5 fill-background" viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" /></svg>,
              },
            ].map(({ label, href, onClick, bg, icon }) => (
              <a
                key={label}
                href={href}
                onClick={(e) => {
                  if (onClick) {
                    e.preventDefault();
                    onClick();
                  }
                }}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 p-3 rounded-xl border border-border/60 hover:border-primary/40 hover:bg-muted/30 transition-colors cursor-pointer group"
              >
                <span className={`w-10 h-10 rounded-full ${bg} flex items-center justify-center`}>
                  {icon}
                </span>
                <span className="text-[11px] font-medium text-foreground/70 group-hover:text-foreground transition-colors">{label}</span>
              </a>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}