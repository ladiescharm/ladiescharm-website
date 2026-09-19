import type { SupabaseClient } from "@supabase/supabase-js";
import { mapWithConcurrency } from "@/lib/concurrency";

export type StockAdjustItem = {
  product_id: number;
  variant_id: number | null;
  quantity: number;
};

type StockTable = "products" | "product_variants";
type StockMap = Map<number, number | null>;

async function readStock(
  admin: SupabaseClient,
  table: StockTable,
  ids: number[]
): Promise<StockMap> {
  const map: StockMap = new Map();
  if (ids.length === 0) return map;

  const { data, error } = await admin.from(table).select("id, stock").in("id", ids);
  if (error) console.error(`readStock(${table}):`, error.message);
  for (const row of (data ?? []) as { id: number; stock: number | null }[]) {
    map.set(row.id, row.stock);
  }
  return map;
}

async function writeStock(
  admin: SupabaseClient,
  item: StockAdjustItem,
  table: StockTable,
  id: number,
  newStock: number,
  sign: 1 | -1
): Promise<boolean> {
  if (sign === -1) {
    // Conditional WHERE (stock >= quantity) so a concurrent decrement that
    // drained the stock makes the WHERE match zero rows and the update no-ops.
    const { error, data } = await admin
      .from(table)
      .update({ stock: newStock })
      .eq("id", id)
      .gte("stock", item.quantity)
      .select("id");
    return !error && !!data && data.length > 0;
  }

  const { error } = await admin.from(table).update({ stock: newStock }).eq("id", id);
  return !error;
}

async function restoreStock(
  admin: SupabaseClient,
  applied: { table: StockTable; id: number; prev: number | null }[]
): Promise<void> {
  await mapWithConcurrency(applied, 8, async ({ table, id, prev }) => {
    const { error } = await admin.from(table).update({ stock: prev }).eq("id", id);
    if (error) console.error(`restoreStock(${table}#${id}):`, error.message);
  });
}

/**
 * Adjusts stock for a set of order items, in the app rather than via a DB
 * trigger. Pass a service-role client — writes to `products` /
 * `product_variants` are service-role only (see rls_rules.sql).
 *
 * sign = -1 : decrement stock (order placed at checkout)
 * sign = +1 : restore stock (order cancelled or returned)
 *
 * All stock levels are read up front in one query per table (not one per
 * item), then decrements are conditional updates (`stock >= quantity`) so a
 * concurrent checkout of the same last unit fails instead of overselling.
 * Returns `false` only for sign=-1 when any item couldn't be decremented
 * (insufficient stock in the race window); in that case any decrements
 * already applied are restored before returning. For sign=+1 returns `true`.
 *
 * ponytail: still a read-modify-write per item, so two concurrent checkouts
 * of the same row can both pass the guard. Move to a SQL RPC doing
 * `UPDATE ... SET stock = stock - qty` if true concurrency safety is needed.
 */
export async function adjustStockForOrderItems(
  admin: SupabaseClient,
  items: StockAdjustItem[],
  sign: 1 | -1
): Promise<boolean> {
  const variantIds = [
    ...new Set(items.filter((i) => i.variant_id).map((i) => i.variant_id as number)),
  ];
  const productIds = [
    ...new Set(items.filter((i) => !i.variant_id && i.product_id).map((i) => i.product_id)),
  ];

  const [variantStock, productStock] = await Promise.all([
    readStock(admin, "product_variants", variantIds),
    readStock(admin, "products", productIds),
  ]);

  const applied: { table: StockTable; id: number; prev: number | null }[] = [];

  for (const item of items) {
    const table: StockTable = item.variant_id ? "product_variants" : "products";
    const id = (item.variant_id ?? item.product_id) as number;
    const current = (item.variant_id ? variantStock : productStock).get(id);

    if (current === undefined) {
      if (sign === -1) {
        await restoreStock(admin, applied);
        return false;
      }
      continue;
    }

    const newStock = Math.max((current ?? 0) + sign * item.quantity, 0);
    const ok = await writeStock(admin, item, table, id, newStock, sign);

    if (!ok) {
      if (sign === -1) {
        // Roll back decrements already applied for this batch — the caller
        // will abort the order, so stock must be left untouched.
        await restoreStock(admin, applied);
        return false;
      }
      continue;
    }

    applied.push({ table, id, prev: current });
  }

  return true;
}
