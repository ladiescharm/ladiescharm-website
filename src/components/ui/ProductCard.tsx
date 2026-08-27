import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { WishlistButton } from "@/components/ui/WishlistButton";
import { AddToCartButton } from "@/components/ui/AddToCartButton";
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
    <Link
      href={`/product/${product.slug}`}
      className="group block outline-none focus-visible:ring-2 focus-visible:ring-rose-petal focus-visible:ring-offset-2 rounded-2xl"
      id={`product-card-${product.slug}`}
    >
      <div className="relative overflow-hidden rounded-2xl bg-champagne/50 ring-1 ring-charcoal/5 aspect-square mb-3 transition-shadow duration-300 group-hover:shadow-lg group-hover:shadow-charcoal/10">
        {/* Product Image or Placeholder */}
        {product.images && product.images.length > 0 ? (
          <ProductImage
            src={product.images[0]}
            alt={product.name}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 28vw, (min-width: 640px) 45vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-linear-to-br from-blush via-champagne to-blush/60 flex items-center justify-center transition-transform duration-500 group-hover:scale-105">
            <span className="text-5xl font-heading text-rose-petal/30 select-none">
              {product.name.charAt(0)}
            </span>
          </div>
        )}

        {/* Subtle gradient so the bottom-corner controls stay legible over any photo */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-charcoal/15 to-transparent pointer-events-none" />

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

        {/* Wishlist toggle */}
        <div className="absolute top-3 right-3 z-10">
          <WishlistButton product={product} />
        </div>

        {/* Variant count, moved to bottom-left now that the cart button owns bottom-right */}
        {product.variants.length > 1 && (
          <div className="absolute bottom-3 left-3 z-10 text-[10px] text-white bg-charcoal/60 backdrop-blur-sm px-2 py-0.5 rounded-full inline-flex items-center gap-1">
            <Shapes className="w-3 h-3" />
            {product.variants.length}
          </div>
        )}

        {/* Quick add to cart — always tappable on touch, fades in on hover for pointer devices */}
        <div className="absolute bottom-3 right-3 z-10 opacity-90 md:opacity-0 md:translate-y-1 transition-all duration-200 md:group-hover:opacity-100 md:group-hover:translate-y-0">
          <AddToCartButton product={product} className="w-9 h-9" />
        </div>
      </div>

      <div className="px-1">
        <h3 className="text-sm font-medium text-charcoal line-clamp-1 group-hover:text-rose-petal transition-colors">
          {product.name}
        </h3>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
          <span className="text-sm font-semibold text-rose-petal">
            {formatPrice(product.price)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-muted-foreground line-through">
              {formatPrice(product.compareAtPrice!)}
            </span>
          )}
          {product.salesCount !== undefined && product.salesCount > 0 && (
            <>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground/70">
                {product.salesCount} sold
              </span>
            </>
          )}
          {reviewSummary && reviewSummary.count > 0 && (
            <>
              <span className="text-xs text-muted-foreground md:block hidden">·</span>
              <span className="inline-flex items-center gap-x-1 text-xs text-muted-foreground">
                <RatingStars rating={reviewSummary.average} size="w-3 h-3" />
                {reviewSummary.average.toFixed(1)} ({reviewSummary.count})
              </span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}