"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { getAuthUsersByIds } from "@/lib/admin-users";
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
    slug: string | null;
    product_images: { image_url: string; sort_order: number }[];
  } | null;
  product_variants: {
    id: number;
    price: number;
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
          id, name, price, slug,
          product_images(image_url, sort_order),
          product_options(id, name)
        ),
        product_variants(
          id, price, sku,
          variant_images(image_url, sort_order),
          variant_options(product_option_values(option_id, value))
        )
      )
    `
    )
    .order("updated_at", { ascending: false });

  if (error) return { error: error.message, carts: [] };

  // auth.users isn't exposed through PostgREST, so cart owners (email +
  // anonymous flag) are resolved through the Supabase Admin Auth API — one
  // pass for all carts instead of a `getUserById` per cart.
  const ownerIds = [...new Set((carts ?? []).map((cart) => cart.auth_user_id))];
  const ownersById = await getAuthUsersByIds(admin, ownerIds);

  const cartsWithOwners = (carts ?? []).map((cart) => {
    const owner = ownersById.get(cart.auth_user_id);
    return {
      ...cart,
      owner: owner ? { email: owner.email, isAnonymous: owner.isAnonymous } : null,
    };
  });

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
