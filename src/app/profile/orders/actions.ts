"use server";

import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { adjustStockForOrderItems } from "@/lib/stock";
import { syncSalesCountForOrder } from "@/lib/sales-count";
import { addCartItem } from "@/app/actions/cart";
import {
  guardCustomerCancelOrder,
  guardCustomerInitiateReturn,
  guardCustomerReorder,
  InvalidTransitionError,
  type OrderRecord,
} from "@/lib/order-state-machine";

/** "Cancel Order" — customer side (customer UI matrix). Guarded: only while
 * `order.status === 'confirmed'`. */
export async function cancelOrder(orderId: number, reason: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const { data: order } = await supabase
    .from("orders")
    .select("status, payment_method, payment_status, postex_status, tracking_number")
    .eq("id", orderId)
    .eq("customer_id", user.id)
    .single();

  if (!order) return { error: "Order not found." };

  let patch;
  try {
    patch = guardCustomerCancelOrder(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: "This order is no longer eligible for cancellation." };
    throw err;
  }

  if (patch.postex_status && order.tracking_number) {
    // Cancel the PostEx delivery so the parcel isn't shipped after the
    // order is cancelled. Best-effort — a courier API hiccup doesn't block
    // the order cancellation; leave postex_status untouched so the admin
    // "Cancel PostEx" action stays available as a manual fallback.
    const { cancelPostExOrder } = await import("@/lib/postex");
    const res = await cancelPostExOrder(order.tracking_number);
    if (!res.success) {
      delete patch.postex_status;
    }
  }

  const { error: cancelError } = await supabase
    .from("cancellations")
    .insert({ order_id: orderId, customer_id: user.id, reason });

  if (cancelError) {
    console.error("Cancel order error (insert):", cancelError);
    return { error: "Failed to record cancellation." };
  }

  const { error } = await supabase.from("orders").update(patch).eq("id", orderId);
  if (error) {
    console.error("Cancel order error:", error);
    return { error: "Failed to cancel order." };
  }

  // Restore the stock this order had taken. Reads are fine through the
  // user-scoped client (customer owns this order), but the actual stock
  // write needs the service-role client (catalog writes are service-role
  // only — see rls_rules.sql).
  const { data: items } = await supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);

  if (items && items.length > 0) {
    const admin = createAdminClient();
    await adjustStockForOrderItems(admin, items, 1);
  }

  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  revalidatePath("/admin");
  return { success: true };
}

/** "Initiate Return" — customer UI matrix. Guarded: delivered order, and no
 * returns row already exists for it (any status — once one return has been
 * requested for an order, per docs/order_status_flow.md it isn't reopened). */
export async function initiateReturn(orderId: number, reason: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const { data: order } = await supabase
    .from("orders")
    .select("status, payment_method, payment_status, postex_status")
    .eq("id", orderId)
    .eq("customer_id", user.id)
    .single();

  if (!order) return { error: "Order not found." };

  const { data: existingReturn } = await supabase
    .from("returns")
    .select("status")
    .eq("order_id", orderId)
    .maybeSingle();

  try {
    guardCustomerInitiateReturn(order as OrderRecord, existingReturn);
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return {
        error: existingReturn
          ? "A return has already been requested for this order."
          : "This order is not eligible for a return.",
      };
    }
    throw err;
  }

  const { error: returnError } = await supabase
    .from("returns")
    .insert({ order_id: orderId, customer_id: user.id, reason, status: "pending" });

  if (returnError) {
    console.error("Initiate return error:", returnError);
    return { error: "Failed to submit return request." };
  }

  await supabase.from("orders").update({ status: "return_requested" }).eq("id", orderId);
  await syncSalesCountForOrder(createAdminClient(), orderId); // no longer counts as delivered

  revalidatePath("/profile/orders");
  revalidatePath("/admin");
  return { success: true };
}

/** "Reorder Items" — customer UI matrix. Guarded: only once the order is
 * done (`cancelled` or `returned`). */
export async function reorderOrderItems(orderId: number) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const { data: order } = await supabase
    .from("orders")
    .select("status, payment_method, payment_status, postex_status")
    .eq("id", orderId)
    .eq("customer_id", user.id)
    .single();

  if (!order) return { error: "Order not found." };

  try {
    guardCustomerReorder(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: "This order isn't eligible for reordering." };
    throw err;
  }

  const { data: items, error } = await supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);

  if (error || !items) {
    return { error: "Failed to fetch order items." };
  }

  for (const item of items) {
    await addCartItem(item.product_id, item.variant_id, item.quantity, "");
  }

  return { success: true };
}
