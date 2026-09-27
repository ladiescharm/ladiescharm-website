"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "@/app/admin/actions";
import { allocateDiscount, orderTotals } from "@/lib/discount-math";
import { getAuthUserByEmail } from "@/lib/admin-users";
import { sendOrderConfirmationEmail } from "@/lib/email/send";

export interface ManualOrderItemInput {
  name: string;
  price: number;
  quantity: number;
  customText?: string;
  material?: string;
}

export interface ManualOrderPayload {
  customerName: string;
  contactPhone: string;
  contactEmail?: string;
  address: string;
  city: string;
  state: string;
  notes?: string;
  adminNotes?: string;
  discountAmount: number;
  deliveryCharges: number;
  includeGiftItem: boolean;
  giftItemName?: string;
  sendEmail: boolean;
  items: ManualOrderItemInput[];
}

export async function createManualOrder(payload: ManualOrderPayload) {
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

  // A free gift rides along as a zero-priced line so it appears on the receipt.
  const giftName = payload.giftItemName?.trim() ?? "";
  const items: ManualOrderItemInput[] =
    payload.includeGiftItem && giftName
      ? [...validItems, { name: `${giftName} (Gift)`, price: 0, quantity: 1 }]
      : validItems;

  const lineTotals = items.map((item) =>
    Math.max(0, Number(item.price || 0)) * Math.max(1, Number(item.quantity || 1))
  );
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);

  const shippingCost = Math.max(0, Number(payload.deliveryCharges || 0));
  // orderTotals' only caller, as of this writing; caps the discount at the
  // goods subtotal (orders_discount_within_subtotal) and floors the total at
  // zero. createStallOrder's copy of this arithmetic is equivalent, but the
  // checkout route's variant only floors the total — bounded instead by the
  // fixed-amount coupon clamp upstream (coupons.ts:283) with
  // orders_discount_within_subtotal as the last line of defence — so this
  // helper keeps neither in step.
  const { discount, total } = orderTotals(
    subtotal,
    shippingCost,
    Number(payload.discountAmount || 0)
  );

  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `MAN-${timestamp}-${random}`;

  // Link the order to a registered account when the email matches one, so it
  // shows up in the customer's /profile/orders. Guests stay null.
  const contactEmail = payload.contactEmail?.trim() || "";
  let customerId: string | null = null;
  if (contactEmail) {
    const user = await getAuthUserByEmail(admin, contactEmail);
    customerId = user?.id ?? null;
  }

  const { data: orderData, error: orderError } = await admin
    .from("orders")
    .insert({
      order_number: orderNumber,
      customer_id: customerId,
      contact_email: contactEmail || null,
      contact_phone: payload.contactPhone.trim(),
      shipping_name: payload.customerName.trim(),
      shipping_address: payload.address.trim(),
      shipping_city: payload.city.trim() || "Lahore",
      shipping_state: payload.state.trim() || "Punjab",
      shipping_country: "pk",
      notes: payload.notes?.trim() || "Created via Manual Order",
      admin_notes: payload.adminNotes?.trim() || "Created via Manual Order",
      payment_method: "cod",
      payment_status: "pending",
      status: "confirmed",
      subtotal,
      shipping_cost: shippingCost,
      discount_amount: discount,
      total,
    })
    .select("id, order_number")
    .single();

  if (orderError || !orderData) {
    console.error("[ManualOrder] Order insertion error:", orderError);
    return { error: orderError?.message || "Failed to save order." };
  }

  // Book a manual discount in the ledger. Manual discounts don't feed any usage
  // limit, so a failed write is logged rather than sinking the order.
  if (discount > 0) {
    const { error: ledgerError } = await admin
      .from("order_discounts")
      .insert({ order_id: orderData.id, kind: "manual", code: "MANUAL", amount: discount });
    if (ledgerError) console.error("[ManualOrder] Discount ledger insertion error:", ledgerError);
  }

  // Each line carries its share of the discount.
  const lineDiscounts = allocateDiscount(lineTotals, discount);

  const orderItemsData = items.map((item, i) => ({
    order_id: orderData.id,
    product_id: null,
    variant_id: null,
    product_name: item.name.trim(),
    product_options: {
      custom_text: item.customText || null,
      material: item.material || null,
      is_custom_order: true,
    },
    quantity: Math.max(1, Number(item.quantity || 1)),
    unit_price: Math.max(0, Number(item.price || 0)),
    total_price: lineTotals[i],
    discount_amount: lineDiscounts[i] ?? 0,
  }));

  const { error: itemsError } = await admin.from("order_items").insert(orderItemsData);
  if (itemsError) {
    console.error("[ManualOrder] Items insertion error:", itemsError);
    // Compensating delete rather than a transaction: roll the order back so the
    // admin's retry doesn't leave a confirmed, item-less order behind (and
    // isn't tempted into a second order, since the number is generated per
    // call). order_discounts.order_id cascades on delete, so deleting the order
    // takes the ledger row with it.
    const { error: rollbackError } = await admin.from("orders").delete().eq("id", orderData.id);
    if (rollbackError) {
      // Never masks the failure the admin is actually told about.
      console.error("[ManualOrder] Rollback delete error:", rollbackError);
    }
    return { error: itemsError.message || "Failed to save order items." };
  }

  if (payload.sendEmail) {
    await sendOrderConfirmationEmail(admin, orderData.id);
  }

  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, orderId: orderData.id, orderNumber };
}

// ── Manual order email preference (persisted in store_settings) ─────────────
// The store_settings key deliberately keeps its original
// "stall_order_send_email_pref" name. Renaming it would orphan whatever
// preference admins have already set, and the point of this task is a move,
// not a migration.

const MANUAL_ORDER_EMAIL_KEY = "stall_order_send_email_pref";

export async function getManualOrderEmailPref(): Promise<boolean> {
  const admin = createAdminClient();
  try {
    const { data } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", MANUAL_ORDER_EMAIL_KEY)
      .single();
    return data?.value === "true";
  } catch {
    return false;
  }
}

export async function setManualOrderEmailPref(enabled: boolean) {
  const admin = createAdminClient();
  const { error } = await admin.from("store_settings").upsert({
    key: MANUAL_ORDER_EMAIL_KEY,
    value: String(enabled),
    updated_at: new Date().toISOString(),
  });
  // Surfaced to the caller rather than swallowed: a silently failed write
  // reports success in the admin UI while nothing persisted.
  if (error) throw error;
}
