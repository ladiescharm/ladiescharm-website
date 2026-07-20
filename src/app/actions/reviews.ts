"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

export async function submitReview(
  productId: number,
  orderItemId: number,
  rating: number,
  title: string,
  comment: string
) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "You must be logged in to leave a review." };

  // Insert the review
  const { error } = await supabase
    .from("product_reviews")
    .insert({
      product_id: productId,
      auth_user_id: user.id,
      order_item_id: orderItemId,
      rating,
      title,
      comment,
      status: "pending",
      is_verified_purchase: true
    });

  if (error) {
    if (error.code === '23505') { // Unique constraint violation (product_user_unique)
      return { error: "You have already reviewed this product." };
    }
    console.error("Submit review error:", error);
    return { error: "Failed to submit review. Please try again." };
  }

  revalidatePath("/profile/orders");
  revalidatePath(`/product/${productId}`); // If we knew the slug, we'd revalidate it. We can just revalidate the layout later if needed.
  return { success: true };
}
