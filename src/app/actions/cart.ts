"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { CartItem, SelectedCustomizations } from "@/lib/types";
import { getProductsByIds } from "@/lib/data/products";

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getSupabase() {
  const cookieStore = await cookies();
  return createClient(cookieStore);
}

/**
 * Finds (or creates) the cart row for the currently authenticated user.
 * Returns the cart UUID, or null if there is no session.
 */
async function getOrCreateCart(): Promise<string | null> {
  const supabase = await getSupabase();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // Look for an existing cart owned by this user
  const { data: existing } = await supabase
    .from("carts")
    .select("id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (existing) return existing.id;

  // No cart yet — create one
  const { data: created, error } = await supabase
    .from("carts")
    .insert({ auth_user_id: user.id })
    .select("id")
    .single();

  if (error) {
    console.error("getOrCreateCart:", error.message);
    return null;
  }

  return created.id;
}

/** Max purchasable quantity for a product+variant from current stock. */
async function getStockLimit(
  productId: number,
  variantId: number | null
): Promise<number> {
  const [product] = await getProductsByIds([productId]);
  if (!product) return 0;
  if (variantId !== null) {
    const variant = product.variants.find((v) => v.id === variantId);
    return variant ? variant.stock : 0;
  }
  return product.stockQuantity;
}

// ─── Public Actions ───────────────────────────────────────────────────────────

/**
 * Load all cart items for the current user, with full Product objects attached.
 * Creates the cart row implicitly if missing.
 */
export async function getCartItems(): Promise<CartItem[]> {
  const supabase = await getSupabase();

  const cartId = await getOrCreateCart();
  if (!cartId) return [];

  const { data: rows, error } = await supabase
    .from("cart_items")
    .select("id, product_id, variant_id, quantity, special_note")
    .eq("cart_id", cartId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("getCartItems:", error.message);
    return [];
  }
  if (!rows || rows.length === 0) return [];

  // Batch-fetch the full Product objects so the CartProvider has everything it
  // needs for display (images, price, name, variant options, etc.)
  const uniqueProductIds = [...new Set(rows.map((r) => r.product_id as number))];
  const products = await getProductsByIds(uniqueProductIds);
  const productMap = new Map(products.map((p) => [p.id, p]));

  const cartItems: CartItem[] = [];
  for (const row of rows) {
    const product = productMap.get(row.product_id as number);
    if (!product) continue; // product deleted from catalog

    const variantId = (row.variant_id as number | null) ?? null;
    const variant = variantId
      ? (product.variants.find((v) => v.id === variantId) ?? null)
      : null;

    // Derive the SelectedCustomizations map from the matched variant's options
    // e.g. { "Color": "Red", "Size": "XL" } → { color: "Red", size: "XL" }
    const customizations: SelectedCustomizations = {};
    if (variant) {
      for (const [key, value] of Object.entries(variant.options)) {
        const lk = key.toLowerCase() as keyof SelectedCustomizations;
        (customizations as Record<string, string>)[lk] = value;
      }
    }

    cartItems.push({
      id: row.id as string,
      product,
      variantId,
      quantity: row.quantity as number,
      specialNote: (row.special_note as string | null) ?? "",
      customizations,
      cartItemId: `${product.id}__v${variantId ?? 0}`,
    });
  }

  return cartItems;
}

/**
 * Add an item to the DB cart. If a row with the same (cart_id, product_id,
 * variant_id) already exists the quantity is incremented rather than doubled.
 *
 * Returns the UUID of the new (or existing) cart_items row, or null on error.
 */
export async function addCartItem(
  productId: number,
  variantId: number | null,
  quantity: number,
  specialNote: string
): Promise<{ id: string | null; error: string | null }> {
  const supabase = await getSupabase();

  const cartId = await getOrCreateCart();
  if (!cartId) return { id: null, error: "No active session" };

  const stockLimit = await getStockLimit(productId, variantId);

  // Check for an existing row for this product+variant combination
  let query = supabase
    .from("cart_items")
    .select("id, quantity")
    .eq("cart_id", cartId)
    .eq("product_id", productId);

  if (variantId !== null) {
    query = query.eq("variant_id", variantId);
  } else {
    query = query.is("variant_id", null);
  }

  const { data: existing } = await query.maybeSingle();

  if (existing) {
    // Increment existing row quantity, capped by available stock
    const newQty = Math.min((existing.quantity as number) + quantity, stockLimit);
    const { error } = await supabase
      .from("cart_items")
      .update({ quantity: newQty, special_note: specialNote || null })
      .eq("id", existing.id);

    if (error) {
      console.error("addCartItem(update):", error.message);
      return { id: null, error: error.message };
    }
    return { id: existing.id as string, error: null };
  }

  // Insert new row
  const insertPayload: Record<string, unknown> = {
    cart_id: cartId,
    product_id: productId,
    quantity: Math.min(quantity, stockLimit),
    special_note: specialNote || null,
  };
  if (variantId !== null) insertPayload.variant_id = variantId;

  const { data: inserted, error: insertError } = await supabase
    .from("cart_items")
    .insert(insertPayload)
    .select("id")
    .single();

  if (insertError) {
    console.error("addCartItem(insert):", insertError.message);
    return { id: null, error: insertError.message };
  }

  return { id: inserted.id as string, error: null };
}

/**
 * Update the quantity of an existing cart_items row.
 * If quantity <= 0 the row is deleted instead.
 */
export async function updateCartItemQuantity(
  cartItemDbId: string,
  quantity: number
): Promise<{ error: string | null }> {
  if (quantity <= 0) {
    return removeCartItem(cartItemDbId);
  }

  const supabase = await getSupabase();

  const { data: row } = await supabase
    .from("cart_items")
    .select("product_id, variant_id")
    .eq("id", cartItemDbId)
    .maybeSingle();

  let capped = quantity;
  if (row) {
    const variantId = (row.variant_id as number | null) ?? null;
    const limit = await getStockLimit(
      row.product_id as number,
      variantId
    );
    capped = Math.min(quantity, limit);
  }

  const { error } = await supabase
    .from("cart_items")
    .update({ quantity: capped })
    .eq("id", cartItemDbId);

  if (error) {
    console.error("updateCartItemQuantity:", error.message);
    return { error: error.message };
  }
  return { error: null };
}

/**
 * Delete a single cart_items row.
 */
export async function removeCartItem(
  cartItemDbId: string
): Promise<{ error: string | null }> {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("id", cartItemDbId);

  if (error) {
    console.error("removeCartItem:", error.message);
    return { error: error.message };
  }
  return { error: null };
}

/**
 * Delete several cart_items rows in one statement.
 */
export async function removeCartItems(
  cartItemDbIds: string[]
): Promise<{ error: string | null }> {
  if (cartItemDbIds.length === 0) return { error: null };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("cart_items")
    .delete()
    .in("id", cartItemDbIds);

  if (error) {
    console.error("removeCartItems:", error.message);
    return { error: error.message };
  }
  return { error: null };
}

/**
 * Remove all items from the current user's cart.
 */
export async function clearCartItems(): Promise<{ error: string | null }> {
  const supabase = await getSupabase();

  const cartId = await getOrCreateCart();
  if (!cartId) return { error: "No active session" };

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("cart_id", cartId);

  if (error) {
    console.error("clearCartItems:", error.message);
    return { error: error.message };
  }
  return { error: null };
}
