import Link from "next/link";
import { Heart, ArrowLeft } from "lucide-react";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { ProductCard } from "@/components/ui/ProductCard";
import { getWishlistItems } from "@/app/actions/wishlist";
import { getReviewSummaries } from "@/lib/data/reviews";
import { getLiveStoreSale } from "@/app/actions/coupons";

export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  const items = await getWishlistItems();
  const storeSale = await getLiveStoreSale();
  const reviewSummaries = items.length > 0 ? await getReviewSummaries(items.map((p) => p.id)) : new Map();

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 bg-background">
        <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center">
          <Heart className="w-10 h-10 text-primary" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Your wishlist is empty
        </h1>
        <p className="text-muted-foreground text-center max-w-sm">
          Save the pieces you love by tapping the heart on any product, and
          they&apos;ll show up here.
        </p>
        <Link href="/shop">
          <ShimmerButton>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Continue Shopping
          </ShimmerButton>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <h1 className="font-heading text-3xl font-bold text-foreground mb-8">
          My Wishlist
        </h1>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6 stagger-children">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} salePercent={storeSale?.discountPercent} reviewSummary={reviewSummaries.get(product.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}
