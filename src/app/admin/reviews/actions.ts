"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";
import { guardAdminApproveReview, guardAdminRejectReview, InvalidTransitionError } from "@/lib/order-state-machine";

import type { ReviewStatus } from "@/lib/order-state-machine";

export type { ReviewStatus };

export async function getAdminReviews(status: ReviewStatus | "all" = "pending") {
  await requireAdmin();
  const admin = createAdminClient();

  let query = admin
    .from("product_reviews")
    .select(
      `
      id, created_at, rating, comment, status, helpful_count, auth_user_id,
      products(id, name),
      review_images(id, image_url, sort_order)
    `
    )
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) return { error: error.message, reviews: [] };

  // auth.users isn't exposed through PostgREST, so the reviewer's email is
  // resolved through the Supabase Admin Auth API (same approach as the
  // carts admin view).
  const reviewsWithAuthors = await Promise.all(
    (data ?? []).map(async review => {
      const { data: userData } = await admin.auth.admin.getUserById(review.auth_user_id);
      return {
        ...review,
        reviewer: userData?.user ? { email: userData.user.email ?? null } : null,
      };
    })
  );

  return { reviews: reviewsWithAuthors };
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
