import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { Star, ShieldCheck, Download, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ReviewStatus } from "@/lib/order-state-machine";
import { getAdminReviews, type AdminReview, type AdminReviewImage } from "./actions";
import { ReviewRowActions } from "./ReviewRowActions";
import { DarazImportTab } from "./DarazImportTab";

const statusTabs: { value: ReviewStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string }>;
}) {
  const { tab, status } = await searchParams;
  const activeTab = tab === "import" ? "import" : "reviews";
  const activeStatus = (statusTabs.some(t => t.value === status) ? status : "pending") as ReviewStatus | "all";

  const { reviews, error } = activeTab === "reviews"
    ? await getAdminReviews(activeStatus)
    : { reviews: [], error: null };

  return (
    <div className="px-10 py-10">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-foreground mb-1">Reviews</h1>
        <p className="text-sm text-muted-foreground">Manage reviews from website and Daraz</p>
      </div>

      {/* Top-level tabs */}
      <div className="flex items-center gap-1 mb-8 border-b border-border">
        <Link
          href="/admin/reviews?tab=reviews&status=pending"
          className={
            "px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors " +
            (activeTab === "reviews"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground")
          }
        >
          All Reviews
        </Link>
        <Link
          href="/admin/reviews?tab=import"
          className={
            "px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors inline-flex items-center gap-1.5 " +
            (activeTab === "import"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground")
          }
        >
          <Download className="w-3.5 h-3.5" />
          Import from Daraz
        </Link>
      </div>

      {activeTab === "import" ? (
        <DarazImportTab />
      ) : (
        <>
          {/* Status sub-tabs */}
          <div className="flex items-center gap-1 mb-6">
            {statusTabs.map(s => (
              <Link
                key={s.value}
                href={`/admin/reviews?tab=reviews&status=${s.value}`}
                className={
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-colors " +
                  (activeStatus === s.value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50")
                }
              >
                {s.label}
              </Link>
            ))}
          </div>

          {error ? (
            <div className="text-destructive text-sm">Error loading reviews: {error}</div>
          ) : reviews.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">
              No {activeStatus !== "all" ? activeStatus : ""} reviews.
            </p>
          ) : (
            <div className="space-y-4">
              {reviews.map((review: AdminReview) => (
                <div key={review.id} className="rounded-lg border border-border/60 bg-background p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-3.5 w-3.5 ${i < review.rating ? "fill-star text-star" : "text-muted-foreground/30"}`}
                            />
                          ))}
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            review.source === "daraz"
                              ? "text-[10px] py-0 h-4 border-info-border text-info gap-1"
                              : "text-[10px] py-0 h-4 border-success/40 text-success gap-1"
                          }
                        >
                          {review.source === "daraz" ? "Daraz" : <><ShieldCheck className="h-3 w-3" /> Verified purchase</>}
                        </Badge>
                        {review.source === "daraz" && review.products?.daraz_id && (
                          <a
                            href={`https://www.daraz.pk/products/i${review.products.daraz_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-muted-foreground hover:text-info transition-colors"
                            title="View on Daraz"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      {review.products?.slug ? (
                        <Link href={`/product/${review.products.slug}`} className="text-sm font-medium text-foreground hover:underline">
                          {review.products.name}
                        </Link>
                      ) : (
                        <p className="text-sm font-medium text-foreground">Unknown product</p>
                      )}
                      {review.order_items?.product_options && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {Object.entries(review.order_items.product_options).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {review.reviewer?.email ?? "Unknown reviewer"} ·{" "}
                        {new Date(review.created_at).toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <ReviewRowActions reviewId={review.id} status={review.status} />
                  </div>

                  {review.comment && <p className="text-sm text-muted-foreground mt-1">{review.comment}</p>}

                  {review.review_images?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {review.review_images
                        .slice()
                        .sort((a: AdminReviewImage, b: AdminReviewImage) => a.sort_order - b.sort_order)
                        .map((img: AdminReviewImage) => (
                          <ProductImage
                            key={img.id}
                            src={img.image_url}
                            alt="Review"
                            width={64}
                            height={64}
                            className="h-16 w-16 rounded-md object-cover border border-border"
                          />
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
