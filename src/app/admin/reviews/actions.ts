"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";
import { getAuthUsersByIds } from "@/lib/admin-users";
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
  // website reviews resolve email via one Admin Auth lookup for all ids.
  const userIds = [
    ...new Set(
      (data ?? [])
        .filter((r) => r.source !== "daraz")
        .map((r) => r.auth_user_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const emailsById = await getAuthUsersByIds(admin, userIds);

  const reviewsWithAuthors = (data ?? []).map((review) => {
    if (review.source === "daraz") {
      return {
        ...review,
        reviewer: { email: review.buyer_name ?? "Daraz Buyer" },
      };
    }
    if (!review.auth_user_id) {
      return { ...review, reviewer: { email: "Unknown" } };
    }
    const user = emailsById.get(review.auth_user_id);
    return { ...review, reviewer: user === undefined ? null : { email: user.email } };
  });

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

  // Natural key for order-less rows: (product, buyer[, comment]). Rows with a
  // daraz_order_id are covered by the DB partial unique index instead.
  const orderlessKey = (productId: number, buyerName: string, comment: string | null) =>
    comment ? `${productId}\u0000${buyerName}\u0000${comment}` : `${productId}\u0000${buyerName}`;

  // Pre-load the existing natural keys for every order-less row in one query
  // rather than one lookup per row.
  const orderlessProductIds = [
    ...new Set(
      rows
        .filter((r) => !String(r.orderId ?? ""))
        .map((r) => productIdByDaraz.get(Number(r.productId)))
        .filter((id): id is number => Boolean(id))
    ),
  ];
  const seenOrderlessKeys = new Set<string>();
  if (orderlessProductIds.length > 0) {
    const { data: existingRows } = await admin
      .from("product_reviews")
      .select("product_id, buyer_name, comment")
      .eq("source", "daraz")
      .in("product_id", orderlessProductIds);
    for (const r of existingRows ?? []) {
      seenOrderlessKeys.add(orderlessKey(r.product_id, r.buyer_name ?? "", r.comment));
    }
  }

  const pendingImages: { review_id: number; image_url: string; sort_order: number }[] = [];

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

    if (!darazOrderId && seenOrderlessKeys.has(orderlessKey(websiteProductId, buyerName, comment))) {
      result.skipped++;
      continue;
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

    if (!darazOrderId) {
      seenOrderlessKeys.add(orderlessKey(websiteProductId, buyerName, comment));
    }

    // Queue review images (external URLs, no upload needed) for one bulk insert.
    const images = (row.reviewImages ?? []).filter(Boolean);
    if (review) {
      images.forEach((url, i) =>
        pendingImages.push({ review_id: review.id, image_url: url, sort_order: i })
      );
    }

    result.imported++;
  }

  if (pendingImages.length > 0) {
    const { error: imageError } = await admin.from("review_images").insert(pendingImages);
    if (imageError) result.errors.push(`Failed to insert review images: ${imageError.message}`);
  }

  return result;
}
