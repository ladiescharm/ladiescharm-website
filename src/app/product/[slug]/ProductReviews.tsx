"use client";

import { useState } from "react";
import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { Star, BadgeCheck } from "lucide-react";
import { WriteReviewButton } from "@/app/profile/orders/WriteReviewButton";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { Checkbox } from "@/components/ui/checkbox";
import type { ProductReview, ReviewSummary } from "@/lib/data/reviews";

function Stars({ rating, size = "w-4 h-4" }: { rating: number; size?: string }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= Math.round(rating)
            ? "fill-star text-star"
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

type SortKey = "relevance" | "recent" | "rating_high" | "rating_low";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "relevance", label: "Most Relevant" },
  { key: "recent", label: "Most Recent" },
  { key: "rating_high", label: "Highest Rating" },
  { key: "rating_low", label: "Lowest Rating" },
];

function relevanceScore(review: ProductReview): number {
  let score = 0;
  if (review.review_images.length > 0) score += 2;
  if (review.comment && review.comment.trim().length >= 80) score += 1;
  if (review.comment && review.comment.trim().length >= 30) score += 1;
  score += Math.min(review.helpful_count, 10) / 10;
  return score;
}

function sortReviews(reviews: ProductReview[], sort: SortKey): ProductReview[] {
  const sorted = [...reviews];
  switch (sort) {
    case "recent":
      sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      break;
    case "rating_high":
      sorted.sort((a, b) => b.rating - a.rating);
      break;
    case "rating_low":
      sorted.sort((a, b) => a.rating - b.rating);
      break;
    case "relevance":
      sorted.sort((a, b) => relevanceScore(b) - relevanceScore(a) || b.rating - a.rating);
      break;
  }
  return sorted;
}

const PAGE_SIZE = 5;

export function ProductReviews({
  productId,
  productName,
  reviews,
  summary,
  isLoggedIn,
  myReview,
  hasPurchased,
}: ProductReviewsProps) {
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [withImages, setWithImages] = useState(false);
  const [sort, setSort] = useState<SortKey>("relevance");
  const [page, setPage] = useState(0);

  const openLightbox = (images: string[], index: number) => {
    setLightboxImages(images);
    setLightboxIndex(index);
  };
  const closeLightbox = () => setLightboxImages([]);
  const goToPrevImage = () => setLightboxIndex((i) => (i - 1 + lightboxImages.length) % lightboxImages.length);
  const goToNextImage = () => setLightboxIndex((i) => (i + 1) % lightboxImages.length);

  let filteredReviews = filterRating
    ? reviews.filter((r) => Math.round(r.rating) === filterRating)
    : reviews;
  if (withImages) filteredReviews = filteredReviews.filter((r) => r.review_images.length > 0);
  const visibleReviews = sortReviews(filteredReviews, sort);

  const totalPages = Math.max(1, Math.ceil(visibleReviews.length / PAGE_SIZE));
  const start = Math.min(page, totalPages - 1) * PAGE_SIZE;
  const shownReviews = visibleReviews.slice(start, start + PAGE_SIZE);

  const reviewAction = !isLoggedIn ? (
    <Link
      href="/login"
      className="text-xs font-medium text-primary hover:text-accent-foreground underline underline-offset-2"
    >
      Log in to write a review
    </Link>
  ) : myReview ? (
    <p className="text-xs text-muted-foreground">
      You&apos;ve already reviewed this product
      {myReview.status === "pending" && " — it&apos;s awaiting approval."}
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
    <div className="mt-16">
      <h2 className="font-heading text-2xl font-bold text-foreground mb-8">
        Customer Reviews
      </h2>

      <div className={`grid gap-8 ${summary.count > 0 ? "lg:grid-cols-[280px_1fr]" : ""}`}>
        {/* ── Summary + write-a-review entry point ── */}
        {summary.count > 0 && (
          <div className="lg:sticky lg:top-5 lg:self-start">
            <div className="rounded-xl border border-border/60 bg-secondary/20 p-5">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-foreground">
                  {summary.average.toFixed(1)}
                </span>
                <span className="text-sm text-muted-foreground">/ 5</span>
              </div>
              <Stars rating={summary.average} />
              <p className="mt-1 text-xs text-muted-foreground">
                Based on {summary.count} {summary.count === 1 ? "review" : "reviews"}
              </p>

              {/* Rating breakdown bars — clickable to filter */}
              <div className="mt-4 space-y-1">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = summary.breakdown[star];
                  const pct = (count / summary.count) * 100;
                  const isActive = filterRating === star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => { setFilterRating(isActive ? null : star); setPage(0); }}
                      className={
                        "flex items-center gap-2 text-[11px] w-full rounded px-1 py-0.5 transition-colors " +
                        (isActive
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted/50")
                      }
                    >
                      <span className="w-6 shrink-0 text-left">{star}★</span>
                      <div className="h-1.5 flex-1 rounded-full bg-border/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-star"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-5 shrink-0 text-right">{count}</span>
                    </button>
                  );
                })}
              </div>

              {filterRating && (
                <button
                  type="button"
                  onClick={() => { setFilterRating(null); setPage(0); }}
                  className="mt-2 text-[11px] text-primary hover:text-accent-foreground underline underline-offset-2"
                >
                  Clear filter ({filterRating}★)
                </button>
              )}

              <div className="mt-5 flex flex-col [&>button]:w-full">
                {reviewAction}
              </div>
            </div>
          </div>
        )}

        {/* ── Reviews list ── */}
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => { setSort(opt.key); setPage(0); }}
                className={
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors " +
                  (sort === opt.key
                    ? "border-primary bg-primary text-white"
                    : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground")
                }
              >
                {opt.label}
              </button>
            ))}
            {reviews.some((r) => r.review_images.length > 0) && (
              <div
                className={
                  "inline-flex items-center rounded-full border transition-colors " +
                  (withImages
                    ? "border-primary bg-primary text-white"
                    : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground")
                }
              >
                <Checkbox
                  id="reviews-with-photos"
                  checked={withImages}
                  onCheckedChange={(checked) => {
                    setWithImages(checked === true);
                    setPage(0);
                  }}
                  aria-label="Only show reviews with photos"
                  className="ml-3 size-3.5 rounded-none border-0 bg-transparent p-0 shadow-none data-checked:border-transparent data-checked:bg-transparent data-checked:text-white dark:data-checked:bg-transparent"
                />
                {/* Sibling of the checkbox, not its parent — the label spans the
                    rest of the pill so the whole chip is a hit target, and
                    nesting a button inside a label toggles twice. */}
                <label
                  htmlFor="reviews-with-photos"
                  className="cursor-pointer select-none px-3 py-1 text-xs font-medium"
                >
                  With Photos
                </label>
              </div>
            )}
          </div>

          <div className="space-y-6">
          {shownReviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 px-4 text-center">
              <p className="text-sm font-medium text-foreground">
                {filterRating ? `No ${filterRating}-star reviews` : withImages ? "No photo reviews" : "No reviews yet"}
              </p>
              {!filterRating && reviewAction}
            </div>
          ) : (
            shownReviews.map((review) => (
              <div key={review.id} className="border-b border-border/60 pb-6 last:border-b-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary shrink-0">
                      {review.reviewer_name.charAt(0).toUpperCase()}
                    </span>
                    <div className="flex min-w-0 flex-col">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{review.reviewer_name}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-medium text-success border border-success-border w-fit">
                          <BadgeCheck className="h-3 w-3" />
                          Verified Purchase
                        </span>
                      </span>
                      <Stars rating={review.rating} size="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {timeAgo(review.created_at)}
                  </span>
                </div>

                {review.comment && (
                  <p className="mt-3 text-sm text-foreground/80 leading-relaxed wrap-break-word">
                    {review.comment}
                  </p>
                )}

                {review.review_images.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {review.review_images.map((img, i) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => openLightbox(
                          review.review_images.map((ri) => ri.image_url),
                          i
                        )}
                        aria-label={`Customer review photo ${i + 1}`}
                        className="relative block h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border/60 cursor-zoom-in"
                      >
                        <ProductImage src={img.image_url} alt="" fill sizes="64px" className="object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-muted-foreground">
                Page {page + 1} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Review image lightbox */}
      <ImageLightbox
        open={lightboxImages.length > 0}
        onClose={closeLightbox}
        src={lightboxImages[lightboxIndex]}
        alt="Review image"
        onPrev={lightboxImages.length > 1 ? goToPrevImage : undefined}
        onNext={lightboxImages.length > 1 ? goToNextImage : undefined}
      />
    </div>
  );
}
