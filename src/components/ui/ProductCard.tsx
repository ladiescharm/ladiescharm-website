import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { WishlistButton } from "@/components/ui/WishlistButton";
import { AddToCartButton } from "@/components/ui/AddToCartButton";
import { AdminProductEditLink } from "@/components/ui/AdminProductEditLink";
import { RatingStars } from "@/components/ui/RatingStars";
import { Shapes } from "lucide-react";

interface ProductCardProps {
  product: Product;
  reviewSummary?: { average: number; count: number };
}

export function ProductCard({ product, reviewSummary }: ProductCardProps) {
  const hasDiscount =
    product.compareAtPrice && product.compareAtPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round(
        ((product.compareAtPrice! - product.price) / product.compareAtPrice!) *
          100
      )
    : 0;

  return (
    <div className="relative group">
      <Link
        href={`/product/${product.slug}`}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-rose-petal focus-visible:ring-offset-2 rounded-xl"
        id={`product-card-${product.slug}`}
      >
      {/* Image block — portrait, editorial focal point */}
      <div className="relative overflow-hidden rounded-2xl bg-champagne ring-1 ring-charcoal/5 aspect-[4/5]">
        {product.images && product.images.length > 0 ? (
          <ProductImage
            src={product.images[0]}
            alt={product.name}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 28vw, (min-width: 640px) 45vw, 50vw"
            className="object-cover transition-transform duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-linear-to-br from-blush via-champagne to-blush/60 flex items-center justify-center transition-transform duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
            <span className="text-6xl font-heading text-rose-petal/30 select-none">
              {product.name.charAt(0)}
            </span>
          </div>
        )}

        {/* Legibility wash for bottom-corner controls */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-charcoal/15 to-transparent pointer-events-none opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
          {product.is_new && (
            <Badge className="bg-velvet text-white text-[10px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-full border-0">
              New
            </Badge>
          )}
          {hasDiscount && (
            <Badge className="bg-rose-petal text-white text-[10px] font-semibold tracking-wide uppercase px-2 py-0.5 rounded-full border-0">
              -{discountPercent}%
            </Badge>
          )}
        </div>

        {/* Hover action bar: "View product" + add-to-cart (+).
            Hidden on hover-only devices; always shown on touch. */}
        <div className="absolute inset-x-0 bottom-0 z-10 p-2 md:translate-y-[120%] md:opacity-0 transition-all duration-200 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <div className="flex items-center gap-1.5">
            <span className="flex-1 h-9 text-center flex items-center justify-center text-xs font-medium text-charcoal bg-white/90 backdrop-blur shadow-sm ring-1 ring-charcoal/5 rounded-full py-2">
              View product
            </span>
            <AddToCartButton
              product={product}
              className="w-9 h-9 shrink-0 bg-white shadow-sm ring-1 ring-charcoal/5 hover:bg-rose-petal hover:text-white rounded-full"
            />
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
        <h3 className="text-sm font-medium text-charcoal line-clamp-2 group-hover:text-rose-petal transition-colors">
          {product.name}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5">
          <span className="text-sm font-medium text-rose-petal">
            {formatPrice(product.price)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-muted-foreground line-through">
              {formatPrice(product.compareAtPrice!)}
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
            {product.salesCount > 0 && <span>{product.salesCount} sold</span>}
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
    <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-2">
      <WishlistButton
        product={product}
        className="flex items-center justify-center rounded-full w-9 h-9 bg-white shadow-sm ring-1 ring-charcoal/5 hover:bg-blush"
      />
      <AdminProductEditLink
        productId={product.id}
        className="flex items-center justify-center rounded-full w-9 h-9 bg-white shadow-sm ring-1 ring-charcoal/5 hover:bg-blush transition-colors"
      />
    </div>
    </div>
  );
}
