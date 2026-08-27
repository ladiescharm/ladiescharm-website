"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Star, ExternalLink } from "lucide-react";

type ReviewImage = { image_url: string };
type ReviewRatings = {
  seller_rating: string;
  overall_rating: string;
  logistics_rating: string;
  product_rating: string;
};
type Review = {
  id: string;
  product_id: string;
  order_id: string;
  review_content: string;
  create_time: string;
  ratings: ReviewRatings;
  review_images: ReviewImage[];
  seller_reply: string | null;
};

type ApiResponse = {
  reviews?: Review[];
  total?: number;
  reviewIdCount?: number;
  message?: string;
  error?: string;
};

function formatDate(ms: string): string {
  const d = new Date(Number(ms));
  return d.toLocaleDateString("en-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Stars({ rating }: { rating: string }) {
  const n = Number(rating) || 0;
  return (
    <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`w-3 h-3 ${i < n ? "fill-amber-400 text-amber-400" : "fill-muted text-muted"}`}
        />
      ))}
      <span className="ml-1">{rating}</span>
    </span>
  );
}

export function FetchDarazReviews() {
  const [itemId, setItemId] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [reviews, setReviews] = React.useState<Review[]>([]);
  const [meta, setMeta] = React.useState<{
    total: number;
    reviewIdCount: number;
    message?: string;
  } | null>(null);
  const [raw, setRaw] = React.useState<unknown>(null);

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setReviews([]);
    setMeta(null);
    setRaw(null);
    try {
      const res = await fetch("/api/admin/playground/test-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: itemId.trim() }),
      });
      const d: ApiResponse = await res.json();
      if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
      setReviews(d.reviews ?? []);
      setMeta({
        total: d.total ?? 0,
        reviewIdCount: d.reviewIdCount ?? 0,
        message: d.message,
      });
      setRaw(d);
      if ((d.reviews?.length ?? 0) > 0) {
        toast.success(`Fetched ${d.reviews!.length} review(s)`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Fetch reviews failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Fetches all reviews for a Daraz product going back up to 90 days (the
        API&apos;s maximum). Paginates through 7-day windows automatically.
        Shows review content, ratings, images, and seller replies.
      </p>
      <form onSubmit={handleFetch} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="test-reviews-item-id">item_id</Label>
          <Input
            id="test-reviews-item-id"
            placeholder="e.g. 646870191"
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            className="w-[220px]"
            inputMode="numeric"
          />
        </div>
        <Button type="submit" disabled={loading || !itemId.trim()} className="gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Star className="w-4 h-4" />}
          {loading ? "Fetching..." : "Fetch Reviews"}
        </Button>
      </form>

      {meta && (
        <div className="border border-border rounded-lg p-3 text-sm space-y-1">
          <p className="font-medium">
            {reviews.length > 0
              ? `${reviews.length} review(s) fetched`
              : meta.message ?? "No reviews found"}
          </p>
          <p className="text-xs text-muted-foreground">
            API total: {meta.total} · Unique review IDs found: {meta.reviewIdCount}
          </p>
        </div>
      )}

      {reviews.length > 0 && (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="border border-border rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>#{r.id}</span>
                  <span>Order #{r.order_id}</span>
                  <span>{formatDate(r.create_time)}</span>
                </div>
                <a
                  href={`https://www.daraz.pk/products/i${r.product_id}.html`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex items-center gap-4">
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Overall</p>
                  <Stars rating={r.ratings.overall_rating} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Product</p>
                  <Stars rating={r.ratings.product_rating} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Seller</p>
                  <Stars rating={r.ratings.seller_rating} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Logistics</p>
                  <Stars rating={r.ratings.logistics_rating} />
                </div>
              </div>

              {r.review_content && (
                <p className="text-sm text-foreground">{r.review_content}</p>
              )}

              {r.review_images?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.review_images?.map((img, i) => (
                    <a key={i} href={img.image_url} target="_blank" rel="noopener noreferrer">
                      <img
                        src={img.image_url}
                        alt={`Review image ${i + 1}`}
                        className="h-16 w-16 rounded-md object-cover border border-border"
                      />
                    </a>
                  ))}
                </div>
              )}

              {r.seller_reply && (
                <div className="bg-muted/50 rounded-md px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Seller reply: </span>
                  {r.seller_reply}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {raw != null && (
        <details className="border border-border rounded-lg text-sm">
          <summary className="cursor-pointer px-3 py-2 font-medium">
            Raw API response
          </summary>
          <pre className="max-h-96 overflow-auto border-t border-border px-3 py-2 text-xs leading-relaxed">
            {JSON.stringify(raw, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
