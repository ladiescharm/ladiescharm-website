"use server";

import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { mapWithConcurrency } from "@/lib/concurrency";

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB per photo
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Submits a review for a product. Two entry points feed this:
 *  - the profile/orders "Write a Review" button, which already knows the
 *    exact delivered order_item_id
 *  - the product page's review form, which only knows the product_id and
 *    lets this function look up whether the user has a delivered order for
 *    it (auto-detected verified purchase, matching the schema's "any
 *    authenticated user can review" design — a purchase isn't required,
 *    it just earns the verified badge when one exists).
 */
export async function submitReview(formData: FormData) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "You must be logged in to leave a review." };

  const productId = Number(formData.get("productId"));
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();
  const explicitOrderItemId = formData.get("orderItemId");
  const images = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);

  if (!productId || !rating || rating < 1 || rating > 5) {
    return { error: "Please provide a valid rating." };
  }
  if (images.length > MAX_IMAGES) {
    return { error: `You can attach up to ${MAX_IMAGES} photos.` };
  }
  for (const img of images) {
    if (!ALLOWED_TYPES.includes(img.type)) {
      return { error: "Photos must be JPEG, PNG, or WebP." };
    }
    if (img.size > MAX_IMAGE_BYTES) {
      return { error: "Each photo must be under 5MB." };
    }
  }

  // ── Resolve order_item_id ──────────────────────────
  let orderItemId: number | null = null;
  let autoDetected = false;
  let reviewedThisProduct = false;

  if (explicitOrderItemId) {
    // Came from the profile/orders flow — confirm it's really this user's
    // delivered order line for this exact product before trusting it.
    const { data: oi } = await supabase
      .from("order_items")
      .select("id, orders!inner(customer_id, status)")
      .eq("id", Number(explicitOrderItemId))
      .eq("product_id", productId)
      .eq("orders.customer_id", user.id)
      .eq("orders.status", "delivered")
      .maybeSingle();

    if (oi) {
      orderItemId = oi.id;
    }
  } else {
    // Came from the product page — auto-detect: does this user have ANY
    // delivered order containing this product that they haven't reviewed yet?
    // Already-reviewed lines are excluded so the user can review the same
    // product from a different (unreviewed) order, not get stuck on one they
    // reviewed before.
    const { data: reviewed } = await supabase
      .from("product_reviews")
      .select("order_item_id")
      .eq("auth_user_id", user.id)
      .eq("product_id", productId)
      .not("order_item_id", "is", null);

    const reviewedIds = (reviewed ?? []).map((r) => r.order_item_id).filter((x): x is number => x != null);
    autoDetected = true;
    reviewedThisProduct = reviewedIds.length > 0;

    let query = supabase
      .from("order_items")
      .select("id, orders!inner(customer_id, status)")
      .eq("product_id", productId)
      .eq("orders.customer_id", user.id)
      .eq("orders.status", "delivered");

    if (reviewedIds.length > 0) query = query.not("id", "in", reviewedIds);

    const { data: oi } = await query.limit(1).maybeSingle();

    if (oi) {
      orderItemId = oi.id;
    }
  }

  if (!orderItemId) {
    return {
      error: autoDetected && reviewedThisProduct
        ? "You have already reviewed this product."
        : "You can only review products you have purchased and received.",
    };
  }

  // ── Insert the review ──────────────────────────────────────────────────────
  const { data: review, error } = await supabase
    .from("product_reviews")
    .insert({
      product_id: productId,
      auth_user_id: user.id,
      order_item_id: orderItemId,
      rating,
      comment,
      status: "pending",
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "You have already reviewed this product." };
    }
    console.error("Submit review error:", error);
    return { error: "Failed to submit review. Please try again." };
  }

  // ── Upload photos, if any ───────────────────────────────────────────────
  // Storage writes to the `images` bucket are service-role only, same as
  // every other upload in this app (see admin's uploadImage action).
  if (images.length > 0) {
    const admin = createAdminClient();

    // Uploads are independent I/O — run them with bounded concurrency instead
    // of one-by-one. Results keep input order so sort_order stays stable.
    const uploaded = await mapWithConcurrency(images, 4, async (file, i) => {
      const ext = file.name.split(".").pop() || "jpg";
      const fileName = `${Math.random().toString(36).substring(2, 15)}.${ext}`;
      const filePath = `reviews/${review.id}/${fileName}`;

      const { error: uploadError } = await admin.storage.from("images").upload(filePath, file);
      if (uploadError) {
        console.error("Review image upload error:", uploadError);
        return null;
      }
      const { data: publicUrl } = admin.storage.from("images").getPublicUrl(filePath);
      return { review_id: review.id, image_url: publicUrl.publicUrl, sort_order: i };
    });
    const imageRows = uploaded.filter(
      (row): row is { review_id: number; image_url: string; sort_order: number } => row != null
    );

    if (imageRows.length > 0) {
      const { error: imagesError } = await admin.from("review_images").insert(imageRows);
      if (imagesError) console.error("Review images insert error:", imagesError);
    }
  }

  revalidatePath("/profile/orders");

  const { data: product } = await supabase.from("products").select("slug").eq("id", productId).maybeSingle();
  if (product?.slug) revalidatePath(`/product/${product.slug}`);

  return { success: true };
}
