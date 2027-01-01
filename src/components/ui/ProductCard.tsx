"use client";

import { useMemo, useState } from "react";
import { cn } from "cn";
import Link from "next/link";
import { formatPrice, isNewArrival, formatCompactCount, MULTICOLOR_SWATCH } from "@/lib/utils";
import { productCardData, type ProductCardData } from "@/lib/product-card";
import { TagChip } from "@/components/ui/TagChip";
import type { TagPoint } from "@/lib/variant-tags";
import { getSaleUnitPrice, formatSalePercent } from "@/lib/item-pricing";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { WishlistButton } from "@/components/ui/WishlistButton";
import { AddToCartButton } from "@/components/ui/AddToCartButton";
import { AdminProductEditLink } from "@/components/ui/AdminProductEditLink";
import { AdminInstagramCardLink } from "@/components/ui/AdminInstagramCardLink";
import { RatingStars } from "@/components/ui/RatingStars";
import { Shapes, ArrowUpRight } from "lucide-react";

// The card shows swatch photos at aspect-4/5 with object-cover, so a tag
// fraction of the natural image must be remapped through the centered crop
// before it can be painted on the container.
const CARD_ASPECT = 4 / 5;
function placeInCrop(p: TagPoint, w: number, h: number): TagPoint {
  const ratio = w / h;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  if (ratio > CARD_ASPECT) {
    // Wider than the frame: height fits, width is cropped at the sides.
    const visible = CARD_ASPECT / ratio;
    return { x: clamp((p.x - (1 - visible) / 2) / visible), y: p.y };
  }
  // Taller than the frame: width fits, height is cropped top/bottom.
  const visible = ratio / CARD_ASPECT;
  return { x: p.x, y: clamp((p.y - (1 - visible) / 2) / visible) };
}

interface ProductCardProps {
  product: Product | ProductCardData;
  eager?: boolean;
  reviewSummary?: { average: number; count: number };
  /** Override the card's link target (e.g. an admin draft preview). */
  href?: string;
  /** Open the card link in a new tab. */
  target?: string;
  /** Hide storefront-only overlays (wishlist / add-to-cart / admin links) — for not-yet-listed drafts. */
  preview?: boolean;
  /** Storewide sale percent (from getLiveStoreSale) — surcharges the card's discount chip. */
  salePercent?: number;
}

export function ProductCard({ product: source, eager, reviewSummary, href, target, preview, salePercent }: ProductCardProps) {
  const product = useMemo(() => "variants" in source ? productCardData(source) : source, [source]);
  // Same charm-rounded sale price the cart, checkout and server charge.
  const candidateSalePrice =
    (salePercent ?? 0) > 0 ? getSaleUnitPrice(product.price, salePercent!) : null;
  const salePrice =
    candidateSalePrice != null && candidateSalePrice < product.price ? candidateSalePrice : null;
  const hasSale = salePrice != null;
  const discountPercent = hasSale ? formatSalePercent(salePercent!) : "";

  const { colors: colorVariants, image: baseImage, cartProduct, variantCount, colorCount } = product;
  const [previewImage, setPreviewImage] = useState<string | undefined>();
  const [selectedImage, setSelectedImage] = useState<string | undefined>();
  const [selectedColorName, setSelectedColorName] = useState<string | undefined>();
  const [hoveredColorId, setHoveredColorId] = useState<number | undefined>();
  const [geometry, setGeometry] = useState<Record<string, { w: number; h: number }>>({});
  const shownImage = previewImage ?? selectedImage ?? baseImage;
  const isColorCompatible = colorVariants.length > 0;

  // When a hovered swatch shares its photo with sibling variants, pin a tag
  // chip where the admin tagged this variant in the photo.
  const hoveredColor = colorVariants.find((cv) => cv.id === hoveredColorId);
  const hoverTag =
    hoveredColor && shownImage === hoveredColor.image
      ? hoveredColor.tag
      : undefined;
  const tagGeometry = hoverTag ? geometry[shownImage] : undefined;
  const tagAt = hoverTag && tagGeometry ? placeInCrop(hoverTag, tagGeometry.w, tagGeometry.h) : hoverTag;

  const handleSwatch = (e: React.MouseEvent, image: string, colorName: string) => {
    e.preventDefault();
    setSelectedImage(image);
    setSelectedColorName(colorName);
  };

  const cardHref =
    href ??
    (selectedColorName
      ? `/product/${product.slug}?color=${encodeURIComponent(selectedColorName)}`
      : `/product/${product.slug}`);

  return (
    <div
      className="relative group"
      onMouseLeave={() => { setPreviewImage(undefined); setHoveredColorId(undefined); }}
    >
      <Link
        href={cardHref}
        target={target}
        {...(target ? { rel: "noopener noreferrer" } : {})}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
        id={`product-card-${product.slug}`}
      >
      {/* Image block — portrait, editorial focal point */}
      <div className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-secondary ring-1 ring-foreground/5 aspect-4/5">
        {shownImage ? (
          <ProductImage
            src={shownImage}
            alt={product.name}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            onLoad={({ currentTarget }) => {
              // Read the actual rendered photo instead of preloading every tagged variant.
              const { naturalWidth: w, naturalHeight: h } = currentTarget;
              if (w && h && colorVariants.some((c) => c.tag && c.image === shownImage)) {
                setGeometry((prev) => prev[shownImage] ? prev : { ...prev, [shownImage]: { w, h } });
              }
            }}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 28vw, (min-width: 640px) 45vw, 50vw"
            className="object-cover transition-transform duration-400 md:group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-linear-to-br from-muted via-secondary to-muted/60 flex items-center justify-center transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] md:group-hover:scale-105">
            <span className="text-6xl font-heading text-primary/30 select-none">
              {product.name.charAt(0)}
            </span>
          </div>
        )}

        {hoverTag && hoveredColor && tagAt && (
          <TagChip
            label={hoveredColor.name}
            className="z-5 pointer-events-none"
            style={{
              left: `${tagAt.x * 100}%`,
              top: `${tagAt.y * 100}%`,
              transform: "translate(-50%, -50%)",
            }}
          />
        )}

        {/* Legibility wash for bottom-corner controls */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-overlay/15 to-transparent pointer-events-none opacity-0 transition-opacity duration-200 md:group-hover:opacity-100" />

        {/* Badges */}
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-col gap-0.5 sm:gap-1.5 z-10">
          {isNewArrival(product.created_at) && (
            <Badge className="h-3.5 sm:h-5 bg-primary-strong text-primary-strong-foreground text-[8px] sm:text-[10px] font-semibold tracking-wide uppercase px-1 sm:px-2 py-0 sm:py-0.5 rounded-full border-0">
              New
            </Badge>
          )}
          {hasSale && (
            <Badge className="h-3.5 sm:h-5 bg-primary text-primary-foreground text-[8px] sm:text-[10px] font-semibold tracking-wide uppercase px-1 sm:px-2 py-0 sm:py-0.5 rounded-full border-0">
              -{discountPercent}%
            </Badge>
          )}
        </div>

        {/* Hover action bar: color swatches + "View product" + add-to-cart (+).
            Hidden on hover-only devices; always shown on touch. */}
        <div className="absolute inset-x-0 bottom-0 z-10 p-1.5 sm:p-2 md:translate-y-[120%] md:opacity-0 transition-all duration-200 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <div className="flex items-center gap-1 sm:gap-1.5">
            {colorVariants.length > 0 && (
              <div className="flex items-center gap-1 sm:gap-1.5">
                {colorVariants.map((cv, index) => {
                  return (
                    <button
                      key={cv.id}
                      type="button"
                      title={cv.name}
                      aria-label={cv.name}
                      onMouseEnter={() => { setPreviewImage(cv.image); setHoveredColorId(cv.id); }}
                      onClick={(e) => handleSwatch(e, cv.image, cv.name)}
                      className={cn(
                        "h-7 w-7 sm:h-9 sm:w-9 shrink-0 rounded-full ring-1 ring-inset ring-overlay-foreground cursor-pointer transition-shadow",
                        selectedColorName === cv.name && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                        // Only 3 swatches fit comfortably on narrow phones; the 4th
                        // appears once there's room, from the sm breakpoint up.
                        index === 3 && "hidden sm:block"
                      )}
                      style={cv.hex && !cv.multicolor ? { backgroundColor: cv.hex } : { background: MULTICOLOR_SWATCH }}
                    />
                  );
                })}
              </div>
            )}

            {isColorCompatible ? (
              <span
                aria-label="View product"
                title="View product"
                className="flex-1 h-7 sm:h-9 flex items-center justify-center min-w-7 sm:min-w-9 gap-1 text-[11px] sm:text-xs font-medium text-foreground bg-card sm:bg-card/90 sm:backdrop-blur shadow-sm ring-1 ring-foreground/5 rounded-full"
              >
                {colorCount - 3 > 0 && <span className="sm:hidden">+{colorCount - 3}</span>}
                {colorCount - 4 > 0 && <span className="hidden sm:inline">+{colorCount - 4}</span>}
                <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            ) : (
              <span className="flex-1 h-7 sm:h-9 flex items-center justify-center gap-1 text-[11px] sm:text-xs font-medium text-foreground bg-card sm:bg-card/90 sm:backdrop-blur shadow-sm ring-1 ring-foreground/5 rounded-full">
                View product
                <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            )}
            {cartProduct && !preview && (
              <AddToCartButton
                product={cartProduct}
                className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 bg-card shadow-sm ring-1 ring-foreground/5 hover:bg-primary hover:text-primary-foreground rounded-full"
              />
            )}
          </div>
        </div>
      </div>

      {/* Content footer — inset, breathing room */}
      <div className="px-1 pt-3">
        {product.categoryName && (
          <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground mb-1">
            {product.categoryName}
          </p>
        )}
        <h3 className="text-sm font-medium text-foreground line-clamp-2 md:group-hover:text-primary transition-colors">
          {product.name}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5">
          {salePrice != null ? (
            <>
              <span className="text-sm font-medium text-primary">
                {formatPrice(salePrice)}
              </span>
              <span className="text-xs text-muted-foreground line-through">
                {formatPrice(product.price)}
              </span>
            </>
          ) : (
            <span className="text-sm font-medium text-primary">
              {formatPrice(product.price)}
            </span>
          )}
          {reviewSummary && reviewSummary.count > 0 && (
            <span className="inline-flex items-center gap-x-1 text-xs text-muted-foreground">
              <RatingStars rating={reviewSummary.average} size="w-3 h-3" />
              {reviewSummary.average.toFixed(1)} ({reviewSummary.count})
            </span>
          )}
        </div>

        {(product.salesCount > 0 || variantCount > 1) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-muted-foreground/70">
            {product.salesCount > 0 && <span>{formatCompactCount(product.salesCount)} sold</span>}
            {product.salesCount > 0 && variantCount > 1 && (
              <span aria-hidden>·</span>
            )}
            {variantCount > 1 && (
              <span className="inline-flex items-center gap-1">
                <Shapes className="w-3 h-3" />
                {variantCount} variants
              </span>
            )}
          </div>
        )}
      </div>
    </Link>

    {/* Overlay controls — siblings of the card link so no nested <a> */}
    {!preview && (
    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 z-10 flex flex-col items-end gap-1.5 sm:gap-2">
      <WishlistButton
        product={product}
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-foreground/5 hover:bg-muted"
      />
      <AdminProductEditLink
        productId={product.id}
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-foreground/5 hover:bg-muted transition-colors"
      />
      <AdminInstagramCardLink
        productId={product.id}
        productName={product.name}
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-foreground/5 hover:bg-muted transition-colors"
      />
    </div>
    )}
    </div>
  );
}