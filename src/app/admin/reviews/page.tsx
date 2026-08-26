import Link from "next/link";
import { ProductImage } from "@/components/ui/ProductImage";
import { Star, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ReviewStatus } from "@/lib/order-state-machine";
import { getAdminReviews } from "./actions";
import { ReviewRowActions } from "./ReviewRowActions";

const tabs: { value: ReviewStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const activeStatus = (tabs.some(t => t.value === status) ? status : "pending") as ReviewStatus | "all";

  const { reviews, error } = await getAdminReviews(activeStatus);

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading reviews: {error}</div>;
  }

  return (
    <div className="px-10 py-10">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-foreground mb-1">Reviews</h1>
        <p className="text-sm text-muted-foreground">Moderate reviews before they go live on product pages</p>
      </div>

      <div className="flex items-center gap-1 mb-8 border-b border-border">
        {tabs.map(tab => (
          <Link
            key={tab.value}
            href={`/admin/reviews?status=${tab.value}`}
            className={
              "px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors " +
              (activeStatus === tab.value
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground py-16 text-center">
          No {activeStatus !== "all" ? activeStatus : ""} reviews.
        </p>
      ) : (
        <div className="space-y-4">
          {reviews.map((review: any) => (
            <div key={review.id} className="rounded-lg border border-border/60 bg-background p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${i < review.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                            }`}
                        />
                      ))}
                    </div>
                    <Badge variant="outline" className="text-[10px] py-0 h-4 border-green-600/40 text-green-700 gap-1">
                      <ShieldCheck className="h-3 w-3" /> Verified purchase
                    </Badge>
                  </div>
                  <p className="text-sm font-medium text-foreground">{review.products?.name ?? "Unknown product"}</p>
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

              {review.title && <p className="text-sm font-medium text-foreground mt-3">{review.title}</p>}
              {review.comment && <p className="text-sm text-muted-foreground mt-1">{review.comment}</p>}

              {review.review_images?.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {review.review_images
                    .slice()
                    .sort((a: any, b: any) => a.sort_order - b.sort_order)
                    .map((img: any) => (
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
    </div>
  );
}
