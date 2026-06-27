"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { ProductCard } from "@/components/ui/ProductCard";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  getProductBySlug,
  getRelatedProducts,
  formatPrice,
  products,
} from "@/lib/data/products";
import { categories } from "@/lib/data/categories";
import type { SelectedCustomizations } from "@/lib/types";
import {
  ChevronRight,
  Minus,
  Plus,
  ShoppingBag,
  Truck,
  Shield,
  RotateCcw,
  Heart,
} from "lucide-react";

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  // Unwrap params synchronously via use()
  // Since this is a client component, we need to handle the promise
  const [resolvedParams, setResolvedParams] = useState<{ slug: string } | null>(null);

  if (!resolvedParams) {
    params.then(setResolvedParams);
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-rose-petal border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <ProductPageInner slug={resolvedParams.slug} />;
}

function ProductPageInner({ slug }: { slug: string }) {
  const product = getProductBySlug(slug);
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [customizations, setCustomizations] = useState<SelectedCustomizations>(
    {}
  );
  const [specialNote, setSpecialNote] = useState("");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);

  if (!product) {
    return (
      <div className="min-h-screen bg-ivory flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Product not found.</p>
        <Link
          href="/"
          className="text-sm font-medium text-rose-petal hover:text-velvet"
        >
          ← Back to Home
        </Link>
      </div>
    );
  }

  const relatedProducts = getRelatedProducts(product, 4);
  const parentCategory = categories.find(
    (c) => c.id === product.categoryId
  );
  const topCategory = parentCategory?.parentId
    ? categories.find((c) => c.id === parentCategory.parentId)
    : parentCategory;

  const hasDiscount =
    product.compareAtPrice && product.compareAtPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round(
        ((product.compareAtPrice! - product.price) / product.compareAtPrice!) *
          100
      )
    : 0;

  const handleAddToCart = () => {
    // Check required customizations
    const missingRequired = product.customizations
      .filter((c) => c.isRequired)
      .find((c) => !customizations[c.type]);

    if (missingRequired) {
      alert(`Please select a ${missingRequired.label}`);
      return;
    }

    addItem(product, quantity, customizations, specialNote);
  };

  return (
    <div className="min-h-screen bg-ivory">
      {/* Breadcrumb */}
      <div className="bg-champagne/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-rose-petal transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3" />
            {topCategory && (
              <>
                <Link
                  href={`/category/${topCategory.slug}`}
                  className="hover:text-rose-petal transition-colors"
                >
                  {topCategory.name}
                </Link>
                <ChevronRight className="w-3 h-3" />
              </>
            )}
            <span className="text-charcoal font-medium truncate max-w-50">
              {product.name}
            </span>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-16">
          {/* Left: Product Image */}
          <div>
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-linear-to-br from-blush via-champagne to-blush/60">
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-heading text-8xl text-rose-petal/20 select-none">
                  {product.name.charAt(0)}
                </span>
              </div>

              {/* Badges */}
              <div className="absolute top-4 left-4 flex flex-col gap-2">
                {product.isNew && (
                  <Badge className="bg-velvet text-white border-0 text-xs">
                    New
                  </Badge>
                )}
                {hasDiscount && (
                  <Badge className="bg-rose-petal text-white border-0 text-xs">
                    -{discountPercent}% Off
                  </Badge>
                )}
              </div>

              {/* Wishlist */}
              <button
                onClick={() => setIsWishlisted(!isWishlisted)}
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                aria-label="Add to wishlist"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isWishlisted
                      ? "fill-rose-petal text-rose-petal"
                      : "text-charcoal/50"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Right: Product Details */}
          <div className="flex flex-col">
            <div>
              {/* Category link */}
              {topCategory && (
                <Link
                  href={`/category/${topCategory.slug}`}
                  className="text-xs font-medium text-rose-petal hover:text-velvet transition-colors uppercase tracking-wider"
                >
                  {topCategory.name}
                </Link>
              )}

              <h1 className="font-heading text-2xl lg:text-3xl font-bold text-charcoal mt-2">
                {product.name}
              </h1>

              {/* Price */}
              <div className="flex items-center gap-3 mt-4">
                <span className="text-2xl font-bold text-rose-petal">
                  {formatPrice(product.price)}
                </span>
                {hasDiscount && (
                  <span className="text-lg text-muted-foreground line-through">
                    {formatPrice(product.compareAtPrice!)}
                  </span>
                )}
                {hasDiscount && (
                  <Badge
                    variant="secondary"
                    className="bg-rose-petal/10 text-rose-petal border-0"
                  >
                    Save {formatPrice(product.compareAtPrice! - product.price)}
                  </Badge>
                )}
              </div>

              <p className="mt-4 text-sm text-charcoal/70 leading-relaxed">
                {product.description}
              </p>
            </div>

            <Separator className="my-6" />

            {/* ─── Customization Options ─── */}
            {product.customizations.length > 0 && (
              <div className="space-y-5">
                <h3 className="text-sm font-semibold text-charcoal uppercase tracking-wider">
                  Customise Your Order
                </h3>

                {product.customizations.map((custom) => (
                  <div key={custom.type}>
                    <label className="text-sm font-medium text-charcoal flex items-center gap-1">
                      {custom.label}
                      {custom.isRequired && (
                        <span className="text-rose-petal">*</span>
                      )}
                    </label>

                    {custom.type === "color" ? (
                      /* Colour swatches */
                      <div className="flex flex-wrap gap-2 mt-2">
                        {custom.options.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() =>
                              setCustomizations((prev) => ({
                                ...prev,
                                color: opt.value,
                              }))
                            }
                            className={`group relative flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                              customizations.color === opt.value
                                ? "border-rose-petal bg-rose-petal/5 text-charcoal"
                                : "border-border hover:border-rose-petal/50 text-charcoal/70"
                            }`}
                            aria-label={opt.label}
                          >
                            {opt.hex && (
                              <span
                                className="w-4 h-4 rounded-full border border-border/50 shrink-0"
                                style={{ backgroundColor: opt.hex }}
                              />
                            )}
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      /* Size / Material buttons */
                      <div className="flex flex-wrap gap-2 mt-2">
                        {custom.options.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() =>
                              setCustomizations((prev) => ({
                                ...prev,
                                [custom.type]: opt.value,
                              }))
                            }
                            className={`px-4 py-2 rounded-lg border text-sm transition-all ${
                              customizations[custom.type] === opt.value
                                ? "border-rose-petal bg-rose-petal/5 text-charcoal font-medium"
                                : "border-border hover:border-rose-petal/50 text-charcoal/70"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Special Note */}
                <div>
                  <label className="text-sm font-medium text-charcoal">
                    Special Requests / Notes
                  </label>
                  <Textarea
                    placeholder="Any special preferences? Custom colour combinations, engraving text, packaging requests..."
                    value={specialNote}
                    onChange={(e) => setSpecialNote(e.target.value)}
                    className="mt-2 bg-white border-border resize-none focus:ring-rose-petal/30 focus:border-rose-petal"
                    rows={3}
                  />
                </div>

                <Separator className="my-2" />
              </div>
            )}

            {/* Quantity + Add to Cart */}
            <div className="flex items-center gap-4 mt-4">
              <div className="flex items-center border border-border rounded-lg">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-10 h-10 flex items-center justify-center hover:bg-blush transition-colors rounded-l-lg"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-12 text-center text-sm font-medium">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="w-10 h-10 flex items-center justify-center hover:bg-blush transition-colors rounded-r-lg"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <ShimmerButton
                size="lg"
                className="flex-1"
                onClick={handleAddToCart}
              >
                <ShoppingBag className="w-4 h-4 mr-2" />
                Add to Bag — {formatPrice(product.price * quantity)}
              </ShimmerButton>
            </div>

            {/* Trust signals */}
            <div className="grid grid-cols-3 gap-3 mt-8">
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-champagne/50 text-center">
                <Truck className="w-5 h-5 text-rose-petal" />
                <span className="text-[11px] text-charcoal/70">
                  Nationwide Delivery
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-champagne/50 text-center">
                <Shield className="w-5 h-5 text-rose-petal" />
                <span className="text-[11px] text-charcoal/70">
                  100% Authentic
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-champagne/50 text-center">
                <RotateCcw className="w-5 h-5 text-rose-petal" />
                <span className="text-[11px] text-charcoal/70">
                  Easy Returns
                </span>
              </div>
            </div>

            {/* SKU + Tags */}
            <div className="mt-6 text-xs text-muted-foreground space-y-1">
              <p>
                <span className="font-medium">SKU:</span> {product.sku}
              </p>
              {product.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <span className="font-medium">Tags:</span>
                  {product.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 bg-blush/50 rounded-full text-charcoal/60"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 lg:mt-24">
            <h2 className="font-heading text-2xl font-bold text-charcoal mb-8">
              You May Also Like
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
