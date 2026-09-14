"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "../actions";

export type AdminCartItem = {
  id: number;
  quantity: number;
  special_note: string | null;
  options: Record<string, string>;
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
        products(
          id, name, price, special_price, slug,
          product_images(image_url, sort_order),
          product_options(id, name)
        ),
        product_variants(
          id, price, special_price, sku,
          variant_images(image_url, sort_order),
          variant_options(product_option_values(option_id, value))
        )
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

  // Assemble each item's variant options (e.g. Color: Red, Size: XL) the same
  // way the storefront loader does — variant_options -> product_option_values
  // names resolve through the product's product_options.
  const cartsWithOptions = cartsWithOwners.map(cart => ({
    ...cart,
    cart_items: (cart.cart_items ?? []).map(item => {
      const productOptions = (item.products as
        | { product_options?: { id: number; name: string }[] }
        | null)?.product_options ?? [];
      const variantOptions = (item.product_variants as
        | { variant_options?: { product_option_values?: { option_id: number; value: string } | null }[] }
        | null)?.variant_options ?? [];

      const options: Record<string, string> = {};
      for (const vo of variantOptions) {
        const pov = vo.product_option_values;
        if (!pov) continue;
        const opt = productOptions.find(po => po.id === pov.option_id);
        if (opt) options[opt.name] = pov.value;
      }

      return { ...item, options } as unknown as AdminCartItem;
    }),
  }));

  return { carts: cartsWithOptions as unknown as AdminCart[] };
}

/** Removes every item from a cart without deleting the cart row itself.
 * Admin-only. */
export async function emptyCart(cartId: number): Promise<{ error: string | null }> {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin.from("cart_items").delete().eq("cart_id", cartId);
  if (error) return { error: error.message };

  revalidatePath("/admin/carts");
  return { error: null };
}
