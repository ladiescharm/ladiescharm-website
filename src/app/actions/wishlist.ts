"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { Product } from "@/lib/types";
import { getProductsByIds } from "@/lib/data/products";

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getSupabase() {
  const cookieStore = await cookies();
  return createClient(cookieStore);
}

// ─── Public Actions ───────────────────────────────────────────────────────────

/**
 * Just the product ids in the current user's wishlist — cheap, used to hydrate
 * the WishlistProvider (heart states across the whole site) without pulling
 * full Product objects.
 */
export async function getWishlistProductIds(): Promise<number[]> {
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: rows, error } = await supabase
    .from("wishlist_items")
    .select("product_id")
    .eq("auth_user_id", user.id);

  if (error) {
    console.error("getWishlistProductIds:", error.message);
    return [];
  }
  return (rows ?? []).map((r) => r.product_id as number);
}


/**
 * Full wishlist, with Product objects attached, ordered newest-saved-first —
 * used by the /wishlist page.
 */
export async function getWishlistItems(): Promise<Product[]> {
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: rows, error } = await supabase
    .from("wishlist_items")
    .select("product_id")
    .eq("auth_user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getWishlistItems:", error.message);
    return [];
  }
  if (!rows || rows.length === 0) return [];

  const orderedIds = rows.map((r) => r.product_id as number);
  const products = await getProductsByIds(orderedIds);
  const productMap = new Map(products.map((p) => [p.id, p]));

  // Re-apply the newest-first order from wishlist_items — getProductsByIds
  // doesn't guarantee row order.
  return orderedIds
    .map((id) => productMap.get(id))
    .filter((p): p is Product => !!p);
}

/**
 * Add a product to the current user's wishlist. Idempotent — re-adding a
 * product already in the wishlist (unique on auth_user_id, product_id) is a
 * no-op rather than an error.
 */
export async function addWishlistItem(
  productId: number
): Promise<{ error: string | null }> {
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "No active session" };

  const { error } = await supabase
    .from("wishlist_items")
    .insert({ auth_user_id: user.id, product_id: productId });

  // 23505 = unique_violation — already wishlisted, treat as success
  if (error && error.code !== "23505") {
    console.error("addWishlistItem:", error.message);
    return { error: error.message };
  }
  return { error: null };
}

/**
 * Remove a product from the current user's wishlist.
 */
export async function removeWishlistItem(
  productId: number
): Promise<{ error: string | null }> {
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "No active session" };

  const { error } = await supabase
    .from("wishlist_items")
    .delete()
    .eq("auth_user_id", user.id)
    .eq("product_id", productId);

  if (error) {
    console.error("removeWishlistItem:", error.message);
    return { error: error.message };
  }
  return { error: null };
}
