"use client";
import { formatPrice } from "@/lib/utils";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { ProductCard } from "@/components/ui/ProductCard";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
;
import type { Product, Category, SelectedCustomizations, ProductVariant } from "@/lib/types";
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

interface ProductClientProps {
  product: Product;
  relatedProducts: Product[];
  categories: Category[];
}

export function ProductClient({ product, relatedProducts, categories }: ProductClientProps) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [customizations, setCustomizations] = useState<SelectedCustomizations>({});
  const [specialNote, setSpecialNote] = useState("");
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [activeVariant, setActiveVariant] = useState<ProductVariant | null>(null);

  // When customizations change, try to find a matching variant
  useEffect(() => {
    if (!product.variants || product.variants.length === 0) return;
    
    // Find variant that matches all selected customizations
    const matchingVariant = product.variants.find(v => {
      // Check if this variant's options match the selected ones
      return Object.entries(v.options).every(([key, value]) => {
         const typeKey = key.toLowerCase();
         // If a customization is selected for this type, it must match
         if (customizations[typeKey as keyof SelectedCustomizations]) {
           return customizations[typeKey as keyof SelectedCustomizations] === value;
         }
         return true; // If not selected yet, don't rule it out
      });
    });
    
    if (matchingVariant) {
      setActiveVariant(matchingVariant);
    }
  }, [customizations, product.variants]);

  const parentCategory = categories.find((c) => c.id === product.category_id);
  const topCategory = parentCategory?.parent_id
    ? categories.find((c) => c.id === parentCategory.parent_id)
    : parentCategory;

  const currentPrice = activeVariant ? (activeVariant.special_price ?? activeVariant.price) : product.price;
  const currentComparePrice = activeVariant ? (activeVariant.special_price ? activeVariant.price : undefined) : product.compareAtPrice;
  const currentStock = activeVariant ? activeVariant.stock : product.stockQuantity;
  const currentSku = activeVariant ? activeVariant.sku : product.sku;

  const hasDiscount = currentComparePrice && currentComparePrice > currentPrice;
  const discountPercent = hasDiscount
    ? Math.round(((currentComparePrice! - currentPrice) / currentComparePrice!) * 100)
    : 0;

  const handleAddToCart = () => {
    const missingRequired = product.customizations
      .filter((c) => c.isRequired)
      .find((c) => !customizations[c.type as keyof SelectedCustomizations]);

    if (missingRequired) {
      alert(`Please select a ${missingRequired.label}`);
      return;
    }

    if (currentStock < quantity) {
      alert(`Sorry, only ${currentStock} left in stock for this selection.`);
      return;
    }

    // Pass the active variant details if needed, for now we pass the customizations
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
              {product.images && product.images.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-heading text-8xl text-rose-petal/20 select-none">
                    {product.name.charAt(0)}
                  </span>
                </div>
              )}

              {/* Badges */}
              <div className="absolute top-4 left-4 flex flex-col gap-2">
                {product.is_new && (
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
                  {formatPrice(currentPrice)}
                </span>
                {hasDiscount && currentComparePrice && (
                  <span className="text-lg text-muted-foreground line-through">
                    {formatPrice(currentComparePrice)}
                  </span>
                )}
                {hasDiscount && currentComparePrice && (
                  <Badge
                    variant="secondary"
                    className="bg-rose-petal/10 text-rose-petal border-0"
                  >
                    Save {formatPrice(currentComparePrice - currentPrice)}
                  </Badge>
                )}
              </div>

              <p className="mt-4 text-sm text-charcoal/70 leading-relaxed whitespace-pre-line">
                {product.main_description || product.product_description}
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
                              customizations[custom.type as keyof SelectedCustomizations] === opt.value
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
                disabled={currentStock < 1}
              >
                <ShoppingBag className="w-4 h-4 mr-2" />
                {currentStock < 1 
                  ? "Out of Stock" 
                  : `Add to Bag — ${formatPrice(currentPrice * quantity)}`}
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
                <span className="font-medium">SKU:</span> {currentSku}
              </p>
              {currentStock > 0 && (
                 <p>
                 <span className="font-medium">Stock:</span> {currentStock} available
               </p>
              )}
              {product.tags && product.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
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
