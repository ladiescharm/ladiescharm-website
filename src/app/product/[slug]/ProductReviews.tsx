"use client";

import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { Star, BadgeCheck } from "lucide-react";
import { WriteReviewButton } from "@/app/profile/orders/WriteReviewButton";
import type { ProductReview, ReviewSummary } from "@/lib/data/reviews";

function Stars({ rating, size = "w-4 h-4" }: { rating: number; size?: string }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= Math.round(rating)
            ? "fill-yellow-400 text-yellow-400"
            : "fill-transparent text-muted-foreground/30"
            }`}
        />
      ))}
    </div>
  );
}

function timeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-PK", { day: "numeric", month: "long", year: "numeric" });
}

interface ProductReviewsProps {
  productId: number;
  productName: string;
  reviews: ProductReview[];
  summary: ReviewSummary;
  isLoggedIn: boolean;
  myReview: { id: number; status: string } | null;
  hasPurchased: boolean;
}

export function ProductReviews({
  productId,
  productName,
  reviews,
  summary,
  isLoggedIn,
  myReview,
  hasPurchased,
}: ProductReviewsProps) {
  const reviewAction = !isLoggedIn ? (
    <Link
      href="/login"
      className="text-xs font-medium text-rose-petal hover:text-velvet underline underline-offset-2"
    >
      Log in to write a review
    </Link>
  ) : myReview ? (
    <p className="text-xs text-muted-foreground">
      You've already reviewed this product
      {myReview.status === "pending" && " — it's awaiting approval."}
    </p>
  ) : hasPurchased ? (
    <WriteReviewButton
      productId={productId}
      orderItemId={null}
      productName={productName}
      triggerLabel="Write a Review"
      triggerClassName="justify-center gap-1.5 text-xs w-full sm:w-auto mt-2"
    />
  ) : null;

  return (
    <div className="mt-16 lg:mt-24">
      <h2 className="font-heading text-2xl font-bold text-charcoal mb-8">
        Customer Reviews
      </h2>

      <div className={`grid gap-8 ${summary.count > 0 ? "lg:grid-cols-[280px_1fr]" : ""}`}>
        {/* ── Summary + write-a-review entry point ── */}
        {summary.count > 0 && (
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-xl border border-border/60 bg-champagne/20 p-5">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-charcoal">
                  {summary.average.toFixed(1)}
                </span>
                <span className="text-sm text-muted-foreground">/ 5</span>
              </div>
              <Stars rating={summary.average} />
              <p className="mt-1 text-xs text-muted-foreground">
                Based on {summary.count} {summary.count === 1 ? "review" : "reviews"}
              </p>

              {/* Rating breakdown bars */}
              <div className="mt-4 space-y-1">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = summary.breakdown[star];
                  const pct = (count / summary.count) * 100;
                  return (
                    <div key={star} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="w-6 shrink-0">{star}★</span>
                      <div className="h-1.5 flex-1 rounded-full bg-border/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-yellow-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-5 shrink-0 text-right">{count}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-col [&>button]:w-full">
                {reviewAction}
              </div>
            </div>
          </div>
        )}

        {/* ── Reviews list ── */}
        <div className="space-y-6">
          {reviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 px-4 text-center">
              <p className="text-sm font-medium text-charcoal">No reviews yet</p>
              {reviewAction}
            </div>
          ) : (
            reviews.map((review) => (
              <div key={review.id} className="border-b border-border/60 pb-6 last:border-b-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Stars rating={review.rating} size="w-3.5 h-3.5" />
                    <span className="text-sm font-medium text-charcoal">{review.reviewer_name}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-medium text-green-700 border border-green-200">
                      <BadgeCheck className="h-3 w-3" />
                      Verified Purchase
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {timeAgo(review.created_at)}
                  </span>
                </div>

                {review.comment && (
                  <p className="mt-1 text-sm text-charcoal/80 leading-relaxed break-words">
                    {review.comment}
                  </p>
                )}

                {review.review_images.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {review.review_images.map((img) => (
                      <a
                        key={img.id}
                        href={img.image_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative block h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border/60"
                      >
                        <ProductImage src={img.image_url} alt="" fill sizes="64px" className="object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
