"use server";

import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/app/admin/actions";
import { sendOrderConfirmationEmail } from "@/lib/email/send";

export interface CustomOrderInquiryInput {
  itemTitle: string;
  customText: string;
  material?: string;
  notes?: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state?: string;
}

export interface CustomOrderItemPayload {
  itemTitle: string;
  customText?: string;
  material?: string;
  unitPrice: number;
  quantity: number;
}

export interface AdminCustomOrderPayload {
  email: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  country?: string;
  items: CustomOrderItemPayload[];
  shippingCost: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  adminNotes?: string;
}

/**
 * Saves customer's custom order inquiry draft to DB and generates WhatsApp link.
 */
export async function submitCustomOrderInquiry(input: CustomOrderInquiryInput) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  // Anonymous guests (cart sessions) are not real logins.
  if (!user || user.is_anonymous) {
    return { error: "You must be signed in to submit a custom order." };
  }

  if (!input.name || !input.phone || !input.address || !input.city) {
    return { error: "Please provide complete contact and shipping details." };
  }

  // Update profile phone if missing
  try {
    await supabase.from("profiles").upsert({
      id: user.id,
      phone_number: input.phone,
      updated_at: new Date().toISOString(),
    });

    // Also update full_name in auth metadata
    await supabase.auth.updateUser({
      data: { full_name: input.name },
    });
  } catch (err) {
    console.error("Error updating profile during custom order inquiry:", err);
  }

  // Save inquiry to custom_order_inquiries table if it exists (ignore error if table not created yet)
  const admin = createAdminClient();
  try {
    await admin.from("custom_order_inquiries").insert({
      user_id: user.id,
      email: input.email || user.email,
      name: input.name,
      phone: input.phone,
      address: input.address,
      city: input.city,
      state: input.state || "",
      item_title: input.itemTitle,
      custom_text: input.customText,
      material: input.material || "",
      notes: input.notes || "",
      created_at: new Date().toISOString(),
    });
  } catch (e) {
    // Graceful fallback if custom_order_inquiries table is optional
    console.log("Custom order inquiry logged locally.");
  }

  // Build formatted WhatsApp message
  const storePhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "923218865127";
  const messageLines = [
    `*CUSTOM ORDER INQUIRY*`,
    ``,
    `*Customer Details:*`,
    `• Name: ${input.name}`,
    `• Email: ${input.email || user.email}`,
    `• Phone: ${input.phone}`,
    `• Shipping Address: ${input.address}, ${input.city}${input.state ? `, ${input.state}` : ""}`,
    ``,
    `*Product Details:*`,
    `• Details: ${input.customText}`,
    ``,
    `I'd like to confirm pricing and place this order!`,
  ].filter(Boolean);

  const whatsappUrl = `https://wa.me/${storePhone}?text=${encodeURIComponent(messageLines.join("\n"))}`;

  return { success: true, whatsappUrl };
}

/**
 * Searches customer profile, saved addresses, or past orders by email for Admin Custom Order creation.
 */
export async function lookupCustomerByEmail(email: string) {
  await requireAdmin();
  const admin = createAdminClient();

  if (!email || !email.trim()) {
    return { error: "Email is required" };
  }

  const cleanEmail = email.trim().toLowerCase();

  // 1. Check custom order inquiries first
  try {
    const { data: inquiry } = await admin
      .from("custom_order_inquiries")
      .select("*")
      .ilike("email", cleanEmail)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (inquiry) {
      return {
        found: true,
        source: "custom_inquiry",
        customerId: inquiry.user_id || null,
        name: inquiry.name || "",
        email: inquiry.email || cleanEmail,
        phone: inquiry.phone || "",
        address: inquiry.address || "",
        city: inquiry.city || "",
        state: inquiry.state || "",
        customText: inquiry.custom_text || "",
        itemTitle: inquiry.item_title || "",
        material: inquiry.material || "",
        notes: inquiry.notes || "",
      };
    }
  } catch (e) {
    // ignore table error if not existing
  }

  // 2. Check orders history for shipping info
  const { data: pastOrder } = await admin
    .from("orders")
    .select("customer_id, shipping_name, contact_phone, shipping_address, shipping_city, shipping_state, contact_email")
    .ilike("contact_email", cleanEmail)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (pastOrder) {
    return {
      found: true,
      source: "orders_history",
      customerId: pastOrder.customer_id || null,
      name: pastOrder.shipping_name || "",
      email: pastOrder.contact_email || cleanEmail,
      phone: pastOrder.contact_phone || "",
      address: pastOrder.shipping_address || "",
      city: pastOrder.shipping_city || "",
      state: pastOrder.shipping_state || "",
    };
  }

  // 3. Search auth users list
  const { data: usersData } = await admin.auth.admin.listUsers();
  const user = usersData?.users?.find(u => u.email?.toLowerCase() === cleanEmail);

  if (user) {
    // Lookup profile for phone number
    const { data: profile } = await admin
      .from("profiles")
      .select("phone_number")
      .eq("id", user.id)
      .maybeSingle();

    return {
      found: true,
      source: "user_profile",
      customerId: user.id,
      name: user.user_metadata?.full_name || "",
      email: user.email || cleanEmail,
      phone: profile?.phone_number || "",
      address: "",
      city: "",
      state: "",
    };
  }

  return {
    found: false,
    message: "No existing customer found with this email. You can manually enter customer details below.",
    email: cleanEmail,
  };
}

/**
 * Creates a custom order from the Admin panel after a WhatsApp chat.
 */
export async function createAdminCustomOrder(payload: AdminCustomOrderPayload) {
  await requireAdmin();
  const admin = createAdminClient();

  if (!payload.email || !payload.name || !payload.items || payload.items.length === 0) {
    return { error: "Please enter customer email, name, and at least one order item." };
  }

  const validItems = payload.items.filter(i => i.itemTitle.trim() && i.unitPrice > 0);
  if (validItems.length === 0) {
    return { error: "Please specify valid item titles and unit prices." };
  }

  const orderNumber = `LC-CUST-${Date.now().toString().slice(-6)}`;
  const subtotal = validItems.reduce((sum, item) => sum + (item.unitPrice * (item.quantity || 1)), 0);
  const total = subtotal + (payload.shippingCost || 0);

  // Search if customer user ID exists for this email
  let customerId: string | null = null;
  try {
    const { data: usersData } = await admin.auth.admin.listUsers();
    const user = usersData?.users?.find(u => u.email?.toLowerCase() === payload.email.toLowerCase().trim());
    if (user) {
      customerId = user.id;
    }
  } catch (e) {
    console.error("Error looking up user ID:", e);
  }

  const firstItemText = validItems[0]?.customText;
  const notesText = firstItemText ? `Customization: ${firstItemText}` : "";

  // Insert into orders table
  const { data: orderData, error: orderError } = await admin
    .from("orders")
    .insert({
      order_number: orderNumber,
      customer_id: customerId,
      contact_email: payload.email.trim(),
      contact_phone: payload.phone || "",
      shipping_name: payload.name,
      shipping_address: payload.address || "Custom Order",
      shipping_city: payload.city || "Handmade Custom",
      shipping_state: payload.state || "",
      shipping_country: payload.country || "pk",
      notes: notesText,
      admin_notes: payload.adminNotes || "Created via Admin Custom Order",
      payment_method: payload.paymentMethod || "cod",
      payment_status: payload.paymentStatus || "pending",
      subtotal: subtotal,
      shipping_cost: payload.shippingCost || 0,
      discount_amount: 0,
      total: total,
      status: payload.orderStatus || "confirmed",
    })
    .select("id, order_number")
    .single();

  if (orderError || !orderData) {
    console.error("Failed to create custom order:", orderError);
    return { error: orderError?.message || "Failed to insert custom order into database." };
  }

  // Insert items into order_items table
  const orderItemsData = validItems.map(item => ({
    order_id: orderData.id,
    product_id: null,
    product_name: item.itemTitle,
    product_options: {
      custom_text: item.customText || null,
      material: item.material || null,
      is_custom_order: true,
    },
    quantity: item.quantity || 1,
    unit_price: item.unitPrice,
    total_price: item.unitPrice * (item.quantity || 1),
  }));

  const { error: itemError } = await admin.from("order_items").insert(orderItemsData);

  if (itemError) {
    console.error("Failed to insert custom order items:", itemError);
  }

  // Try to send order confirmation email if configured
  try {
    await sendOrderConfirmationEmail(admin, orderData.id);
  } catch (err) {
    console.error("Failed to send custom order email:", err);
  }

  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, orderId: orderData.id, orderNumber: orderData.order_number };
}
