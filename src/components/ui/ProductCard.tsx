"use client";

import { useState } from "react";
import { formatPrice, cn, isNewArrival, formatCompactCount } from "@/lib/utils";
import { getSaleUnitPrice, formatSalePercent } from "@/lib/item-pricing";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { WishlistButton } from "@/components/ui/WishlistButton";
import { AddToCartButton } from "@/components/ui/AddToCartButton";
import { AdminProductEditLink } from "@/components/ui/AdminProductEditLink";
import { AdminInstagramCardLink } from "@/components/ui/AdminInstagramCardLink";
import { RatingStars } from "@/components/ui/RatingStars";
import { Shapes, ArrowUpRight } from "lucide-react";
import { resolveColorName, toPastel } from "@/lib/colors";
import { getProxiedImageUrl } from "@/lib/image-loader";

interface ProductCardProps {
  product: Product;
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

export function ProductCard({ product, reviewSummary, href, target, preview, salePercent }: ProductCardProps) {
  // Same charm-rounded sale price the cart, checkout and server charge.
  const candidateSalePrice =
    (salePercent ?? 0) > 0 ? getSaleUnitPrice(product.price, salePercent!) : null;
  const salePrice =
    candidateSalePrice != null && candidateSalePrice < product.price ? candidateSalePrice : null;
  const hasSale = salePrice != null;
  const discountPercent = hasSale ? formatSalePercent(salePercent!) : "";

  // Cards can't offer variant selection, so a multi-variant product routes
  // to the product page (via the pill below) instead of adding to cart blind.
  const needsVariant = product.variants.length > 1;

  // Color swatches: variants whose "Color" option carries its own image.
  const colorKey = product.variants.length
    ? Object.keys(product.variants[0].options).find((k) => k.toLowerCase() === "color")
    : undefined;
  const colorVariants = (() => {
    if (!colorKey) return [] as { id: number; name: string; image: string }[];
    const seen = new Set<string>();
    return product.variants
      .filter((v) => v.images?.length && v.options[colorKey])
      .map((v) => ({ id: v.id, name: v.options[colorKey], image: v.images[0] }))
      .filter((v) => {
        if (seen.has(v.name)) return false;
        seen.add(v.name);
        return true;
      });
  })();

  const baseImage = product.images?.[0] ?? colorVariants[0]?.image;
  const [previewImage, setPreviewImage] = useState<string | undefined>();
  const [selectedImage, setSelectedImage] = useState<string | undefined>();
  const shownImage = previewImage ?? selectedImage ?? baseImage;
  const isColorCompatible = colorVariants.length > 0;

  const handleSwatch = (e: React.MouseEvent, image: string) => {
    e.preventDefault();
    setSelectedImage(image);
  };

  return (
    <div
      className="relative group"
      onMouseLeave={() => setPreviewImage(undefined)}
    >
      <Link
        href={href ?? `/product/${product.slug}`}
        target={target}
        {...(target ? { rel: "noopener noreferrer" } : {})}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-xl"
        id={`product-card-${product.slug}`}
      >
      {/* Image block — portrait, editorial focal point */}
      <div className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-secondary ring-1 ring-charcoal/5 aspect-[4/5]">
        {shownImage ? (
          <ProductImage
            src={shownImage}
            alt={product.name}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 28vw, (min-width: 640px) 45vw, 50vw"
            className="object-cover transition-transform duration-[400ms] md:group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-linear-to-br from-muted via-secondary to-muted/60 flex items-center justify-center transition-transform duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] md:group-hover:scale-105">
            <span className="text-6xl font-heading text-primary/30 select-none">
              {product.name.charAt(0)}
            </span>
          </div>
        )}

        {/* Legibility wash for bottom-corner controls */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-charcoal/15 to-transparent pointer-events-none opacity-0 transition-opacity duration-200 md:group-hover:opacity-100" />

        {/* Badges */}
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-col gap-0.5 sm:gap-1.5 z-10">
          {isNewArrival(product.created_at) && (
            <Badge className="h-3.5 sm:h-5 bg-velvet text-white text-[8px] sm:text-[10px] font-semibold tracking-wide uppercase px-1 sm:px-2 py-0 sm:py-0.5 rounded-full border-0">
              New
            </Badge>
          )}
          {hasSale && (
            <Badge className="h-3.5 sm:h-5 bg-primary text-white text-[8px] sm:text-[10px] font-semibold tracking-wide uppercase px-1 sm:px-2 py-0 sm:py-0.5 rounded-full border-0">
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
                {colorVariants.slice(0, 4).map((cv, index) => {
                  const css = resolveColorName(cv.name);
                  return (
                    <button
                      key={cv.id}
                      type="button"
                      title={cv.name}
                      aria-label={cv.name}
                      onMouseEnter={() => setPreviewImage(cv.image)}
                      onClick={(e) => handleSwatch(e, cv.image)}
                      className={cn(
                        "h-7 w-7 sm:h-9 sm:w-9 shrink-0 rounded-full border border-foreground/15 ring-1 ring-inset ring-white shadow-sm cursor-pointer",
                        // Only 3 swatches fit comfortably on narrow phones; the 4th
                        // appears once there's room, from the sm breakpoint up.
                        index === 3 && "hidden sm:block"
                      )}
                      style={
                        css
                          ? { backgroundColor: toPastel(css) }
                          : {
                              // Swatch dots are 28–36 px — load a 72 px WebP
                              // thumbnail (≈3 KB) instead of the raw source.
                              backgroundImage: `url(${getProxiedImageUrl(cv.image, 72, 70)})`,
                              backgroundSize: "cover",
                              backgroundPosition: "center",
                            }
                      }
                    />
                  );
                })}
              </div>
            )}

            {isColorCompatible ? (
              <span
                aria-label="View product"
                title="View product"
                className="flex-1 h-7 sm:h-9 flex items-center justify-center min-w-7 sm:min-w-9 gap-1 text-[11px] sm:text-xs font-medium text-foreground bg-card sm:bg-card/90 sm:backdrop-blur shadow-sm ring-1 ring-charcoal/5 rounded-full"
              >
                <span className="hidden md:inline">More</span>
                <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            ) : (
              <span className="flex-1 h-7 sm:h-9 flex items-center justify-center gap-1 text-[11px] sm:text-xs font-medium text-foreground bg-card sm:bg-card/90 sm:backdrop-blur shadow-sm ring-1 ring-charcoal/5 rounded-full">
                View product
                <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            )}
            {!needsVariant && !preview && (
              <AddToCartButton
                product={product}
                className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 bg-card shadow-sm ring-1 ring-charcoal/5 hover:bg-primary hover:text-white rounded-full"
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

        {(product.salesCount > 0 || product.variants.length > 1) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-muted-foreground/70">
            {product.salesCount > 0 && <span>{formatCompactCount(product.salesCount)} sold</span>}
            {product.salesCount > 0 && product.variants.length > 1 && (
              <span aria-hidden>·</span>
            )}
            {product.variants.length > 1 && (
              <span className="inline-flex items-center gap-1">
                <Shapes className="w-3 h-3" />
                {product.variants.length} variants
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
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-charcoal/5 hover:bg-muted"
      />
      <AdminProductEditLink
        productId={product.id}
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-charcoal/5 hover:bg-muted transition-colors"
      />
      <AdminInstagramCardLink
        productId={product.id}
        productName={product.name}
        className="flex items-center justify-center rounded-full w-7 h-7 sm:w-9 sm:h-9 bg-card shadow-sm ring-1 ring-charcoal/5 hover:bg-muted transition-colors"
      />
    </div>
    )}
    </div>
  );
}