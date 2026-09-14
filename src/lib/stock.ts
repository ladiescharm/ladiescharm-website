import type { SupabaseClient } from "@supabase/supabase-js";

export type StockAdjustItem = {
  product_id: number;
  variant_id: number | null;
  quantity: number;
};

async function apply(
  admin: SupabaseClient,
  item: StockAdjustItem,
  sign: 1 | -1
): Promise<{ ok: true } | { ok: false }> {
  if (item.variant_id) {
    // Read-then-atomic-write: read current stock, then update with a
    // conditional WHERE (stock >= quantity) so a concurrent decrement that
    // drained the stock makes the WHERE match zero rows and the update no-ops.
    const { data } = await admin
      .from("product_variants")
      .select("stock")
      .eq("id", item.variant_id)
      .single();
    if (!data) return { ok: false };
    const newStock = Math.max(data.stock + sign * item.quantity, 0);

    if (sign === -1) {
      const { error, data } = await admin
        .from("product_variants")
        .update({ stock: newStock })
        .eq("id", item.variant_id)
        .gte("stock", item.quantity)
        .select("id");
      if (error || !data || data.length === 0) return { ok: false };
    } else {
      await admin
        .from("product_variants")
        .update({ stock: newStock })
        .eq("id", item.variant_id);
    }
    return { ok: true };
  }

  if (item.product_id) {
    const { data } = await admin
      .from("products")
      .select("stock")
      .eq("id", item.product_id)
      .single();
    if (!data) return { ok: false };
    const newStock = Math.max((data.stock ?? 0) + sign * item.quantity, 0);

    if (sign === -1) {
      const { error, data } = await admin
        .from("products")
        .update({ stock: newStock })
        .eq("id", item.product_id)
        .gte("stock", item.quantity)
        .select("id");
      if (error || !data || data.length === 0) return { ok: false };
    } else {
      await admin
        .from("products")
        .update({ stock: newStock })
        .eq("id", item.product_id);
    }
    return { ok: true };
  }

  return { ok: false };
}

/**
 * Adjusts stock for a set of order items, in the app rather than via a DB
 * trigger. Pass a service-role client — writes to `products` /
 * `product_variants` are service-role only (see rls_rules.sql).
 *
 * sign = -1 : decrement stock (order placed at checkout)
 * sign = +1 : restore stock (order cancelled or returned)
 *
 * Decrements are atomic conditional updates (`stock >= quantity`), so a
 * concurrent checkout of the same last unit fails instead of overselling.
 * Returns `false` only for sign=-1 when any item couldn't be decremented
 * (insufficient stock in the race window); in that case any decrements
 * already applied are restored before returning. For sign=+1 returns `true`.
 */
export async function adjustStockForOrderItems(
  admin: SupabaseClient,
  items: StockAdjustItem[],
  sign: 1 | -1
): Promise<boolean> {
  const applied: StockAdjustItem[] = [];

  for (const item of items) {
    const result = await apply(admin, item, sign);
    if (result.ok) {
      applied.push(item);
    } else if (sign === -1) {
      // Roll back decrements already applied for this batch — the caller will
      // abort the order, so stock must be left untouched.
      await adjustStockForOrderItems(admin, applied, 1);
      return false;
    }
  }

  return true;
}
