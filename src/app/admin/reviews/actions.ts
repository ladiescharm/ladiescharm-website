"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";

export type ReviewStatus = "pending" | "approved" | "rejected";

export async function getAdminReviews(status: ReviewStatus | "all" = "pending") {
  await requireAdmin();
  const admin = createAdminClient();

  let query = admin
    .from("product_reviews")
    .select(
      `
      id, created_at, rating, title, comment, status, is_verified_purchase, helpful_count, auth_user_id,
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

export async function updateReviewStatus(reviewId: number, status: "approved" | "rejected") {
  await requireAdmin();
  const admin = createAdminClient();

  // Moderation columns (status/helpful_count/is_verified_purchase) are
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
