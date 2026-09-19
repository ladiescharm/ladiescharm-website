"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { allocateDiscount } from "@/lib/discount-math";
import { requireAdmin } from "@/app/admin/actions";
import { sendOrderConfirmationEmail } from "@/lib/email/send";

// ── Stall email preference (persisted in store_settings) ───────────────────

const STALL_EMAIL_KEY = "stall_order_send_email_pref";

export async function getStallEmailPref(): Promise<boolean> {
  const admin = createAdminClient();
  try {
    const { data } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", STALL_EMAIL_KEY)
      .single();
    return data?.value === "true";
  } catch {
    return false;
  }
}

export async function setStallEmailPref(enabled: boolean) {
  const admin = createAdminClient();
  await admin.from("store_settings").upsert({
    key: STALL_EMAIL_KEY,
    value: String(enabled),
    updated_at: new Date().toISOString(),
  });
}

export interface StallOrderItemInput {
  name: string;
  price: number;
  quantity: number;
}

export interface StallOrderPayload {
  customerName: string;
  contactPhone: string;
  contactEmail?: string;
  address: string;
  city: string;
  state: string;
  notes?: string;
  deliveryPaidByCustomer: boolean;
  deliveryCharges: number;
  discountAmount: number;
  sendEmail: boolean;
  items: StallOrderItemInput[];
}

export async function createStallOrder(payload: StallOrderPayload) {
  await requireAdmin();
  const admin = createAdminClient();

  if (!payload.customerName.trim()) {
    return { error: "Customer name is required." };
  }
  if (!payload.contactPhone.trim()) {
    return { error: "Contact phone is required." };
  }
  if (!payload.address.trim()) {
    return { error: "Delivery address is required." };
  }

  const validItems = payload.items.filter(
    (item) => item.name.trim() !== "" && item.quantity > 0
  );

  if (validItems.length === 0) {
    return { error: "Please enter at least one valid item." };
  }

  const subtotal = validItems.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );

  const shippingCost = payload.deliveryPaidByCustomer ? Math.max(0, Number(payload.deliveryCharges || 0)) : 0;
  // Capped at the goods subtotal (orders_discount_within_subtotal).
  const discount = Math.min(subtotal, Math.max(0, Number(payload.discountAmount || 0)));
  const total = Math.max(0, subtotal + shippingCost - discount);

  // Generate unique order number
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `STALL-${timestamp}-${random}`;

  // Insert into orders table
  const { data: orderData, error: orderError } = await admin
    .from("orders")
    .insert({
      order_number: orderNumber,
      contact_email: payload.contactEmail?.trim() || null,
      contact_phone: payload.contactPhone.trim(),
      shipping_name: payload.customerName.trim(),
      shipping_address: payload.address.trim(),
      shipping_city: payload.city.trim() || "Lahore",
      shipping_state: payload.state.trim() || "Punjab",
      shipping_country: "pk",
      notes: payload.notes?.trim() || "Live Stall Order",
      payment_method: "cod",
      payment_status: "paid",
      subtotal,
      shipping_cost: shippingCost,
      discount_amount: discount,
      total,
      status: "delivered", // Stall orders are placed & handed over live
    })
    .select("id")
    .single();

  if (orderError || !orderData) {
    console.error("[StallOrder] Order insertion error:", orderError);
    return { error: orderError?.message || "Failed to save stall order." };
  }

  // Book a manual discount in the ledger. Manual discounts don't feed any usage
  // limit, so a failed write is logged rather than sinking a live stall sale.
  if (discount > 0) {
    const { error: ledgerError } = await admin
      .from("order_discounts")
      .insert({ order_id: orderData.id, kind: "manual", code: "MANUAL", amount: discount });
    if (ledgerError) console.error("[StallOrder] Discount ledger insertion error:", ledgerError);
  }

  // Insert order items (each line carries its share of the discount)
  const lineDiscounts = allocateDiscount(
    validItems.map((item) => Number(item.price || 0) * Math.max(1, Number(item.quantity || 1))),
    discount
  );
  const orderItemsData = validItems.map((item, i) => ({
    order_id: orderData.id,
    product_id: null,
    variant_id: null,
    product_name: item.name.trim(),
    product_options: { is_stall_order: true },
    quantity: Math.max(1, Number(item.quantity || 1)),
    unit_price: Number(item.price || 0),
    total_price: Number(item.price || 0) * Math.max(1, Number(item.quantity || 1)),
    discount_amount: lineDiscounts[i] ?? 0,
  }));

  const { error: itemsError } = await admin.from("order_items").insert(orderItemsData);

  if (itemsError) {
    console.error("[StallOrder] Order items insertion error:", itemsError);
    // Non-fatal, order row was created
  }

  // Optionally send confirmation email if checked and email provided
  if (payload.sendEmail && payload.contactEmail?.trim()) {
    try {
      await sendOrderConfirmationEmail(admin, orderData.id);
    } catch (err) {
      console.error("[StallOrder] Failed to send email confirmation:", err);
    }
  }

  return {
    success: true,
    orderId: orderData.id,
    orderNumber,
    subtotal,
    shippingCost,
    discount,
    total,
    itemsCount: validItems.length,
  };
}
