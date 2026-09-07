"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";
import { guardAdminApproveReview, guardAdminRejectReview, InvalidTransitionError } from "@/lib/order-state-machine";

import type { ReviewStatus } from "@/lib/order-state-machine";
import type { ReviewImageRowWithOrder } from "@/lib/data/reviews";

export type AdminReviewImage = ReviewImageRowWithOrder;

export type AdminReview = {
  id: number;
  created_at: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  helpful_count: number;
  auth_user_id: string | null;
  source: string;
  buyer_name: string | null;
  daraz_order_id: string | null;
  order_item_id: number | null;
  products: { id: number; name: string; slug: string | null; daraz_id: string | null } | null;
  order_items: { variant_id: number | null; product_options: Record<string, string> | null } | null;
  review_images: AdminReviewImage[];
  reviewer: { email: string | null } | null;
};

export async function getAdminReviews(status: ReviewStatus | "all" = "pending", source?: "website" | "daraz" | "all") {
  await requireAdmin();
  const admin = createAdminClient();

  let query = admin
    .from("product_reviews")
    .select(
      `
      id, created_at, rating, comment, status, helpful_count, auth_user_id, source, buyer_name, daraz_order_id, order_item_id,
      products(id, name, slug, daraz_id),
      order_items(variant_id, product_options),
      review_images(id, image_url, sort_order)
    `
    )
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("status", status);
  }
  if (source && source !== "all") {
    query = query.eq("source", source);
  }

  const { data, error } = await query;
  if (error) return { error: error.message, reviews: [] };

  // Resolve reviewer identity: daraz reviews use buyer_name,
  // website reviews resolve email via Admin Auth API.
  const reviewsWithAuthors = await Promise.all(
    (data ?? []).map(async review => {
      if (review.source === "daraz") {
        return {
          ...review,
          reviewer: { email: review.buyer_name ?? "Daraz Buyer" },
        };
      }
      if (!review.auth_user_id) {
        return { ...review, reviewer: { email: "Unknown" } };
      }
      const { data: userData } = await admin.auth.admin.getUserById(review.auth_user_id);
      return {
        ...review,
        reviewer: userData?.user ? { email: userData.user.email ?? null } : null,
      };
    })
  );

  return { reviews: reviewsWithAuthors as unknown as AdminReview[] };
}

/** "Approve Review" / "Reject Review" — reviews & refund matrix, section C.
 * Guarded: only from `pending` — once resolved, moderation is final. */
export async function updateReviewStatus(reviewId: number, status: "approved" | "rejected") {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: review } = await admin.from("product_reviews").select("status").eq("id", reviewId).single();
  if (!review) return { error: "Review not found." };

  try {
    if (status === "approved") guardAdminApproveReview(review);
    else guardAdminRejectReview(review);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: "This review has already been moderated." };
    throw err;
  }

  // Moderation columns (status/helpful_count) are
  // locked out of the `authenticated` grant in RLS, so only this
  // service-role action can flip status.
  const { error } = await admin.from("product_reviews").update({ status }).eq("id", reviewId);
  if (error) return { error: error.message };
  return { success: true };
}

export async function deleteReview(reviewId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  // review_images cascade-delete via FK.
  const { error } = await admin.from("product_reviews").delete().eq("id", reviewId);
  if (error) return { error: error.message };
  return { success: true };
}

type DarazReviewRow = {
  orderId: string | number;
  buyerName: string;
  productId: string | number;
  overallRating?: number | null;
  productRating?: number | null;
  logisticRating?: number | null;
  sellerRating?: number | null;
  comment?: string;
  reviewImages?: string[];
  created?: string;
  sellerReply?: string | null;
};

export type ImportResult = {
  imported: number;
  skipped: number;
  unmatched: number;
  errors: string[];
};

export async function importDarazReviews(rows: DarazReviewRow[]): Promise<ImportResult> {
  await requireAdmin();
  const admin = createAdminClient();

  // 1. Build a map of daraz_id → product_id from products table
  const darazIds = [...new Set(rows.map((r) => Number(r.productId)).filter(Boolean))];
  const { data: products } = await admin
    .from("products")
    .select("id, daraz_id")
    .in("daraz_id", darazIds);

  const productIdByDaraz = new Map<number, number>();
  for (const p of products ?? []) {
    if (p.daraz_id) productIdByDaraz.set(p.daraz_id, p.id);
  }

  const result: ImportResult = { imported: 0, skipped: 0, unmatched: 0, errors: [] };

  for (const row of rows) {
    const darazId = Number(row.productId);
    const websiteProductId = productIdByDaraz.get(darazId);

    if (!websiteProductId) {
      result.unmatched++;
      continue;
    }

    const rating = Math.round(Number(row.overallRating ?? row.productRating) || 5);
    const clampedRating = Math.min(5, Math.max(1, rating));
    const comment = String(row.comment ?? "").trim() || null;
    const darazOrderId = String(row.orderId ?? "");
    const buyerName = String(row.buyerName ?? "Daraz Buyer");

    // Skip if already imported. Duplicates WITH a daraz_order_id are caught by
    // the DB partial unique index (product_id, daraz_order_id) → the insert's
    // 23505 below handles them, no pre-check needed. Order-less rows aren't
    // covered by that index, so guard those with the closest natural key
    // (product, buyer, comment) to keep re-imports from duplicating.
    if (!darazOrderId) {
      const dedupQuery = admin
        .from("product_reviews")
        .select("id")
        .eq("product_id", websiteProductId)
        .eq("source", "daraz")
        .eq("buyer_name", buyerName);
      if (comment) dedupQuery.eq("comment", comment);
      const { data: existing } = await dedupQuery.limit(1).maybeSingle();
      if (existing) {
        result.skipped++;
        continue;
      }
    }

    // Insert the review — use Daraz's original date if available
    const createdAt = row.created ? new Date(row.created).toISOString() : undefined;
    const { data: review, error } = await admin
      .from("product_reviews")
      .insert({
        product_id: websiteProductId,
        rating: clampedRating,
        comment,
        status: "approved",
        source: "daraz",
        buyer_name: buyerName,
        daraz_order_id: darazOrderId || null,
        ...(createdAt && { created_at: createdAt }),
      })
      .select("id")
      .single();

    // A 23505 means the insert's unique index (product_id, daraz_order_id)
    // caught a duplicate — count it as a skip instead of a hard error.
    if (error) {
      if (error.code === "23505") {
        result.skipped++;
        continue;
      }
      result.errors.push(`Failed for daraz_id=${darazId}, order=${darazOrderId}: ${error.message}`);
      continue;
    }

    // Insert review images (external URLs, no upload needed)
    const images = (row.reviewImages ?? []).filter(Boolean);
    if (images.length > 0 && review) {
      const imageRows = images.map((url, i) => ({
        review_id: review.id,
        image_url: url,
        sort_order: i,
      }));
      await admin.from("review_images").insert(imageRows);
    }

    result.imported++;
  }

  return result;
}
