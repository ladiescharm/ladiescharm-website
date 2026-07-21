import type { SupabaseClient } from "@supabase/supabase-js";

export type StockAdjustItem = {
  product_id: number;
  variant_id: number | null;
  quantity: number;
};

/**
 * Adjusts stock for a set of order items, in the app rather than via a DB
 * trigger. Pass a service-role client — writes to `products` /
 * `product_variants` are service-role only (see rls_rules.sql).
 *
 * sign = -1 : decrement stock (order placed at checkout)
 * sign = +1 : restore stock (order cancelled or returned)
 *
 * Each item does a read-then-write, so there's a small race window under
 * concurrent checkouts of the exact same item — acceptable for this store's
 * traffic, but worth knowing if that ever changes.
 */
export async function adjustStockForOrderItems(
  admin: SupabaseClient,
  items: StockAdjustItem[],
  sign: 1 | -1
) {
  // await Promise.all(
  //   items.map(async (item) => {
  //     if (item.variant_id) {
  //       const { data } = await admin
  //         .from("product_variants")
  //         .select("stock")
  //         .eq("id", item.variant_id)
  //         .single();
  //       if (!data) return;
  //       const newStock = Math.max(data.stock + sign * item.quantity, 0);
  //       await admin
  //         .from("product_variants")
  //         .update({ stock: newStock })
  //         .eq("id", item.variant_id);
  //     } else if (item.product_id) {
  //       const { data } = await admin
  //         .from("products")
  //         .select("stock")
  //         .eq("id", item.product_id)
  //         .single();
  //       if (!data) return;
  //       const newStock = Math.max(data.stock + sign * item.quantity, 0);
  //       await admin
  //         .from("products")
  //         .update({ stock: newStock })
  //         .eq("id", item.product_id);
  //     }
  //   })
  // );
}
