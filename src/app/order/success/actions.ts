"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import { createPostExOrder } from "@/lib/postex";
import { getAutoBookPostExSetting } from "@/app/admin/actions";
import { sendOrderConfirmationEmail, sendNewOrderAdminAlert } from "@/lib/email/send";
import { guardConfirmOnlinePayment, InvalidTransitionError, type OrderRecord, type OrderPatch } from "@/lib/order-state-machine";

export interface MarkPaymentSuccessParams {
  orderNumber: string;
  gatewayParams?: Record<string, string | undefined>;
}

export async function markPaymentSuccess({ orderNumber, gatewayParams = {} }: MarkPaymentSuccessParams) {
  const supabase = createAdminClient();

  // Get the order
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, payment_method, payment_status, status, tracking_number, postex_status, shipping_name, contact_phone, shipping_address, shipping_city, notes, total")
    .eq("order_number", orderNumber)
    .single();

  if (!order) return { error: "Order not found" };

  let currentPaymentStatus = order.payment_status;
  let currentOrderStatus = order.status;
  let trackingNumber = order.tracking_number || null;

  // ── Gateway Verification for Online Payments ────────────────────────────────
  // Check gateway response code / status parameters returned by RapidGateway on redirect
  const code = (
    gatewayParams.responseCode ||
    gatewayParams.RESPONSE_CODE ||
    gatewayParams.status_code ||
    gatewayParams.STATUS_CODE ||
    gatewayParams.pp_ResponseCode ||
    gatewayParams.code ||
    gatewayParams.err_code ||
    gatewayParams.res_code ||
    ""
  ).toString().trim();

  const statusStr = (
    gatewayParams.status ||
    gatewayParams.STATUS ||
    gatewayParams.payment_status ||
    gatewayParams.txn_status ||
    gatewayParams.result ||
    ""
  ).toString().trim().toLowerCase();

  // ONLY treat as success if gateway returned explicit success indicators.
  // Manual URL navigation to /order/success without gateway proof will fail this check.
  const isGatewaySuccess =
    code === "000" ||
    code === "00" ||
    code === "0" ||
    code === "200" ||
    statusStr === "success" ||
    statusStr === "completed" ||
    statusStr === "paid" ||
    statusStr === "approved" ||
    statusStr === "ok";

  if (order.payment_method === "rapidpay" && order.payment_status !== "paid") {
    if (isGatewaySuccess) {
      // Order was created as 'pending' at checkout (see api/checkout/route.ts)
      // purely as a placeholder for this redirect — confirming payment is
      // also what promotes it into a real, placed order.
      let patch: OrderPatch;
      try {
        patch = guardConfirmOnlinePayment(order as Pick<OrderRecord, "status">);
      } catch (err) {
        if (err instanceof InvalidTransitionError) {
          // Order wasn't sitting in 'pending' (shouldn't normally happen for
          // a rapidpay order not yet marked paid) — don't block a real
          // successful payment over it, just confirm payment_status.
          console.warn(`[Checkout] ${err.message} — marking payment paid without touching order.status.`);
          patch = { payment_status: "paid" };
        } else {
          throw err;
        }
      }

      const { error } = await supabase
        .from("orders")
        .update(patch)
        .eq("id", order.id);

      if (!error) {
        currentPaymentStatus = "paid";
        if (patch.status) currentOrderStatus = patch.status;
        console.log(`[Checkout] Online payment for order ${order.order_number} verified and marked as PAID.`);
        // Gated by `order.payment_status !== "paid"` above — only fires the
        // first time this order is confirmed, not on every success-page revisit.
        sendOrderConfirmationEmail(supabase, order.id).catch((err) =>
          console.error("[Checkout] Order confirmation email failed:", err)
        );
        sendNewOrderAdminAlert(supabase, order.id).catch((err) =>
          console.error("[Checkout] New-order admin alert failed:", err)
        );
      } else {
        console.error("Failed to mark order as paid:", error);
      }
    } else {
      console.warn(`[Checkout] Order ${order.order_number} accessed success page without verified payment proof. Payment status remains '${currentPaymentStatus}'.`);
    }
  }

  // ── PostEx Delivery Booking ────────────────────────────────────────────────
  const autoBookEnabled = await getAutoBookPostExSetting();

  // Book PostEx automatically ONLY IF auto-book setting is ON, and order is either COD or confirmed PAID online payment.
  const isEligibleForBooking =
    autoBookEnabled &&
    !trackingNumber &&
    (order.payment_method === "cod" || currentPaymentStatus === "paid");

  if (isEligibleForBooking) {
    const { data: items } = await supabase
      .from("order_items")
      .select("product_name, quantity")
      .eq("order_id", order.id);

    const orderDetail = `Ladies Charm Order ${order.order_number}`;
    const itemsCount = (items || []).reduce((acc: number, i: { quantity: number | null }) => acc + (i.quantity || 1), 0);

    const isCOD = order.payment_method === "cod";
    const invoicePayment = isCOD ? order.total : 0;

    const postexRes = await createPostExOrder({
      orderRefNumber: order.order_number,
      customerName: order.shipping_name,
      customerPhone: order.contact_phone,
      deliveryAddress: order.shipping_address,
      cityName: order.shipping_city,
      invoicePayment: invoicePayment,
      itemsCount: itemsCount,
      orderDetail: orderDetail || `Order ${order.order_number}`,
      transactionNotes: `Call the customer before delivering. Allow the customer to open the package before payment.${order.notes ? ' ' + order.notes : ''}`,
    });

    if (postexRes.success && postexRes.trackingNumber) {
      trackingNumber = postexRes.trackingNumber;
      console.log(`[PostEx] Order ${order.order_number} booked delivery with tracking ${trackingNumber}`);

      await supabase
        .from("orders")
        .update({
          tracking_number: trackingNumber,
          postex_status: postexRes.orderStatus || "UnBooked",
        })
        .eq("id", order.id);
    } else {
      console.warn(`[PostEx] Could not book PostEx delivery for order ${order.order_number}:`, postexRes.error);
    }
  }

  // Force a cache revalidation so the admin dashboard and user profile show the new status immediately
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return {
    success: true,
    paymentMethod: order.payment_method,
    paymentStatus: currentPaymentStatus,
    orderStatus: currentOrderStatus,
    postexStatus: order.postex_status || null,
    trackingNumber: trackingNumber,
  };
}
