import type { SupabaseClient } from "@supabase/supabase-js";
import { mapWithConcurrency } from "@/lib/concurrency";

const PAGE_SIZE = 1000; // PostgREST's default max rows per request

/**
 * Recomputes products.sales_count for the products on one order, using the
 * same definition as the recalculate_product_sales RPC: units in DELIVERED web
 * orders. Call it after an order enters or leaves 'delivered' (courier
 * delivery, return requested, return rejected).
 *
 * It recomputes rather than adding/subtracting the order's quantities, so a
 * repeated call or a webhook retry can't double count and it self-corrects any
 * earlier drift. Pass a service-role client (products writes are service-role
 * only).
 */
export async function syncSalesCountForOrder(admin: SupabaseClient, orderId: number): Promise<void> {
  const { data: lines } = await admin.from("order_items").select("product_id").eq("order_id", orderId);
  const ids = [
    ...new Set((lines ?? []).map((l) => l.product_id as number | null).filter((id): id is number => id != null)),
  ];
  if (ids.length === 0) return;

  const totals = new Map<number, number>(ids.map((id) => [id, 0]));
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("order_items")
      .select("product_id, quantity, orders!inner(status)")
      .in("product_id", ids)
      .eq("orders.status", "delivered")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      // Don't write totals built from a partial read.
      console.error("syncSalesCount read:", error.message);
      return;
    }
    for (const row of data ?? []) {
      totals.set(row.product_id, (totals.get(row.product_id) ?? 0) + row.quantity);
    }
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }

  await mapWithConcurrency([...totals], 8, async ([id, total]) => {
    const { error } = await admin.from("products").update({ sales_count: total }).eq("id", id);
    if (error) console.error(`syncSalesCount write #${id}:`, error.message);
  });
}
