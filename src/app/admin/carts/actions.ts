"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";

export type AdminCartItem = {
  id: number;
  quantity: number;
  special_note: string | null;
  products: {
    id: number;
    name: string;
    price: number;
    special_price: number | null;
    slug: string | null;
    product_images: { image_url: string; sort_order: number }[];
  } | null;
  product_variants: {
    id: number;
    price: number;
    special_price: number | null;
    sku: string | null;
    variant_images: { image_url: string; sort_order: number }[];
  } | null;
};

export type AdminCart = {
  id: number;
  auth_user_id: string;
  created_at: string;
  updated_at: string;
  cart_items: AdminCartItem[];
  owner: { email: string | null; isAnonymous: boolean } | null;
};

export async function getAdminCarts() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: carts, error } = await admin
    .from("carts")
    .select(
      `
      id, auth_user_id, created_at, updated_at,
      cart_items(
        id, quantity, special_note,
        products(id, name, price, special_price, slug, product_images(image_url, sort_order)),
        product_variants(id, price, special_price, sku, variant_images(image_url, sort_order))
      )
    `
    )
    .order("updated_at", { ascending: false });

  if (error) return { error: error.message, carts: [] };

  // auth.users isn't exposed through PostgREST, so each cart's owner
  // (email + whether it's an anonymous/guest account) is resolved through
  // the Supabase Admin Auth API instead of a join.
  const cartsWithOwners = await Promise.all(
    (carts ?? []).map(async cart => {
      const { data: userData } = await admin.auth.admin.getUserById(cart.auth_user_id);
      return {
        ...cart,
        owner: userData?.user
          ? {
              email: userData.user.email ?? null,
              // `is_anonymous` is present on Supabase anonymous sign-in
              // users; cast defensively in case your @supabase/supabase-js
              // version hasn't typed it yet.
              isAnonymous: Boolean((userData.user as { is_anonymous?: boolean }).is_anonymous),
            }
          : null,
      };
    })
  );

  return { carts: cartsWithOwners as unknown as AdminCart[] };
}
