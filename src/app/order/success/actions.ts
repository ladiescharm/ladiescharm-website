"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import { createPostExOrder } from "@/lib/postex";
import { getAutoBookPostExSetting } from "@/app/admin/actions";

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
  let trackingNumber = order.tracking_number || null;

  // ── Gateway Verification for Online Payments ────────────────────────────────
  // Check gateway response code / status parameters from URL
  const code = (gatewayParams.responseCode || gatewayParams.RESPONSE_CODE || gatewayParams.status_code || gatewayParams.pp_ResponseCode || gatewayParams.code || '').toString();
  const statusStr = (gatewayParams.status || gatewayParams.STATUS || gatewayParams.payment_status || '').toString().toLowerCase();

  const isGatewaySuccess =
    code === "000" ||
    code === "00" ||
    code === "0" ||
    statusStr === "success" ||
    statusStr === "completed" ||
    statusStr === "paid";

  if (order.payment_method === "rapidpay" && order.payment_status !== "paid") {
    if (isGatewaySuccess) {
      const { error } = await supabase
        .from("orders")
        .update({ payment_status: "paid" })
        .eq("id", order.id);

      if (!error) {
        currentPaymentStatus = "paid";
        console.log(`[Checkout] Online payment for order ${order.order_number} verified and marked as PAID.`);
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

    const orderDetail = (items || []).map((i: any) => `${i.product_name || 'Item'} (x${i.quantity})`).join(", ");
    const itemsCount = (items || []).reduce((acc: number, i: any) => acc + (i.quantity || 1), 0);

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
      transactionNotes: order.notes || "",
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
    orderStatus: order.status,
    postexStatus: order.postex_status || null,
    trackingNumber: trackingNumber,
  };
}
