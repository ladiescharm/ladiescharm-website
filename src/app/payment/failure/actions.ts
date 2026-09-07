"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import { adjustStockForOrderItems, type StockAdjustItem } from "@/lib/stock";
import { guardFailOnlinePayment, InvalidTransitionError } from "@/lib/order-state-machine";
import { sendPaymentFailedEmail } from "@/lib/email/send";
import { SITE_URL } from "@/lib/email/components";

/**
 * Called from /payment/failure — RapidGateway's FAILURE_URL. The order row
 * was only ever created as a `pending` placeholder to give the gateway an
 * order_number for its redirect (see api/checkout/route.ts), so on failure
 * it's deleted outright rather than kept around as a dead `payment_status:
 * 'failed'` row — stock taken off at checkout is restored, and retrying
 * payment creates a fresh order the next time the customer taps Pay.
 */
export async function markPaymentFailure(orderNumber: string) {
  const supabase = createAdminClient();

  // Get the order
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, contact_email, payment_method, payment_status, status, order_items(product_id, variant_id, quantity)")
    .eq("order_number", orderNumber)
    .single();

  if (!order) return { error: "Order not found" };

  // If it actually went through (e.g. a duplicate/late redirect to the
  // failure URL after a real success), don't touch it.
  if (order.payment_status === "paid") return { success: true };

  try {
    guardFailOnlinePayment(order);
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      // Not the pending-online-payment case (shouldn't normally happen —
      // COD never redirects here, and rapidpay orders always start
      // 'pending'). Fall back to the old behavior rather than deleting
      // something that might be a real, already-placed order.
      console.warn(`[Checkout] ${err.message} — marking payment failed instead of deleting.`);
      const { error } = await supabase
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", order.id);

      if (error) {
        console.error("Failed to mark order as failed:", error);
        return { error: "Failed to update payment status" };
      }

      sendPaymentFailedEmail({
        orderNumber: order.order_number,
        contactEmail: order.contact_email,
        retryUrl: `${SITE_URL}/checkout`,
      }).catch((err) => console.error("[Checkout] Payment-failed email failed:", err));

      revalidatePath("/admin");
      revalidatePath("/admin/orders");
      revalidatePath("/profile/orders");
      return { success: true };
    }
    throw err;
  }

  // Restore stock taken off at checkout, then delete the placeholder order
  // (order_items cascade-delete with it — see orders_order_id_fkey in
  // docs/supabase_schema.sql).
  await adjustStockForOrderItems(
    supabase,
    (order.order_items || []).map((i: StockAdjustItem) => ({
      product_id: i.product_id,
      variant_id: i.variant_id,
      quantity: i.quantity,
    })),
    1
  );

  const { error } = await supabase.from("orders").delete().eq("id", order.id);
  if (error) {
    console.error("Failed to delete failed-payment order:", error);
    return { error: "Failed to clean up failed order" };
  }

  sendPaymentFailedEmail({
    orderNumber: order.order_number,
    contactEmail: order.contact_email,
    retryUrl: `${SITE_URL}/checkout`,
  }).catch((err) => console.error("[Checkout] Payment-failed email failed:", err));

  // Force a cache revalidation so the admin dashboard and user profile show the new status immediately
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, deleted: true };
}
