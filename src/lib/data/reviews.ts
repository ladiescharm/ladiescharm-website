import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

export interface ReviewImageRow {
  id: number;
  image_url: string;
}

/** Raw `product_reviews.review_images` row (has the sort_order we use to order them). */
export interface ReviewImageRowWithOrder extends ReviewImageRow {
  sort_order: number;
}

export interface ProductReview {
  id: number;
  rating: number;
  comment: string | null;
  created_at: string;
  helpful_count: number;
  reviewer_name: string;
  source: "website" | "daraz";
  daraz_id: number | null;
  review_images: ReviewImageRow[];
}

interface ReviewRow {
  id: number;
  auth_user_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  helpful_count: number;
  source: "website" | "daraz";
  buyer_name: string | null;
  products?: Array<{ daraz_id: number | null }> | { daraz_id: number | null } | null;
  review_images?: ReviewImageRowWithOrder[];
}

export interface ReviewSummary {
  average: number;
  count: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function summarizeReviews(reviews: ProductReview[]): ReviewSummary {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of reviews) {
    sum += r.rating;
    const bucket = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    breakdown[bucket] += 1;
  }
  const count = reviews.length;
  return { average: count ? sum / count : 0, count, breakdown };
}
/**
 * Approved reviews for a product, each with its images and a display name
 * resolved from the reviewer's default saved address (falls back to
 * "Verified Customer"). `auth.users` itself isn't queryable from the
 * storefront (no name column on `profiles`), so this is the only source of
 * a display name we have — and it needs the service-role client since
 * `user_addresses` RLS only lets a user read their own rows.
 */
export async function getApprovedReviews(productId: number): Promise<ProductReview[]> {
  const admin = createAdminClient();

  const { data: reviews, error } = await admin
    .from("product_reviews")
    .select("id, auth_user_id, rating, comment, created_at, helpful_count, source, buyer_name, products(daraz_id), review_images(id, image_url, sort_order)")
    .eq("product_id", productId)
    .eq("status", "approved")
    .order("created_at", { ascending: false });

  if (error || !reviews) {
    if (error) console.error("getApprovedReviews:", error.message);
    return [];
  }
  if (reviews.length === 0) return [];

  // Only look up addresses for website reviews (daraz reviews have buyer_name)
  const websiteUserIds = Array.from(
    new Set(reviews.filter((r: ReviewRow) => r.auth_user_id && r.source !== "daraz").map((r: ReviewRow) => r.auth_user_id))
  );
  const nameByUser = new Map<string, string>();

  if (websiteUserIds.length > 0) {
    const { data: addresses } = await admin
      .from("user_addresses")
      .select("auth_user_id, full_name, is_default")
      .in("auth_user_id", websiteUserIds);

    for (const a of addresses ?? []) {
      const firstName = (a.full_name || "").trim().split(/\s+/)[0];
      if (!firstName) continue;
      if (a.is_default || !nameByUser.has(a.auth_user_id)) {
        nameByUser.set(a.auth_user_id, firstName);
      }
    }
  }

  return reviews.map((r: ReviewRow) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    created_at: r.created_at,
    helpful_count: r.helpful_count,
    source: r.source ?? "website",
    daraz_id: Array.isArray(r.products) ? r.products[0]?.daraz_id ?? null : r.products?.daraz_id ?? null,
    reviewer_name:
      r.source === "daraz"
        ? (r.buyer_name ?? "Daraz Buyer")
        : nameByUser.get(r.auth_user_id ?? "") ?? "Verified Customer",
    review_images: (r.review_images ?? [])
      .slice()
      .sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order)
      .map((img: { id: number; image_url: string }) => ({ id: img.id, image_url: img.image_url })),
  }));
}

/**
 * Does the current visitor already have a review (any status) for this
 * product? Used to swap the "Write a Review" CTA for a "You already
 * reviewed this" note instead of letting a second submission hit the
 * product_reviews_product_user_unique constraint.
 */
export async function getMyReviewForProduct(productId: number): Promise<{ id: number; status: string } | null> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("product_reviews")
    .select("id, status")
    .eq("product_id", productId)
    .eq("auth_user_id", user.id)
    .maybeSingle();

  return data ?? null;
}

/**
 * Checks if the current authenticated user has a delivered order containing this product.
 */
export async function hasDeliveredOrderForProduct(productId: number): Promise<boolean> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: oi } = await supabase
    .from("order_items")
    .select("id, orders!inner(customer_id, status)")
    .eq("product_id", productId)
    .eq("orders.customer_id", user.id)
    .eq("orders.status", "delivered")
    .limit(1)
    .maybeSingle();

  return !!oi;
}

/** Lightweight { average, count } for a batch of product IDs (approved only). */
export async function getReviewSummaries(productIds: number[]): Promise<Map<number, { average: number; count: number }>> {
  if (productIds.length === 0) return new Map();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("product_reviews")
    .select("product_id, rating")
    .eq("status", "approved")
    .in("product_id", productIds);

  if (error || !data) return new Map();

  const sums = new Map<number, { total: number; count: number }>();
  for (const row of data) {
    const pid = row.product_id as number;
    const entry = sums.get(pid) ?? { total: 0, count: 0 };
    entry.total += row.rating;
    entry.count += 1;
    sums.set(pid, entry);
  }

  const result = new Map<number, { average: number; count: number }>();
  for (const [pid, { total, count }] of sums) {
    result.set(pid, { average: total / count, count });
  }
  return result;
}
