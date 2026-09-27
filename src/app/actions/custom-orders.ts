"use server";

import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { requireAdmin } from "@/app/admin/actions";
import { getAuthUserByEmail } from "@/lib/admin-users";

export interface CustomOrderInquiryInput {
  itemTitle: string;
  customText: string;
  material?: string;
  notes?: string;
  detailsOnWhatsApp?: boolean;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state?: string;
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
  const detailsOnWhatsApp = Boolean(input.detailsOnWhatsApp);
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
      custom_text: detailsOnWhatsApp ? "" : input.customText,
      material: input.material || "",
      notes: detailsOnWhatsApp ? "Details already provided on WhatsApp" : input.notes || "",
      created_at: new Date().toISOString(),
    });
  } catch {
    // Graceful fallback if custom_order_inquiries table is optional
    console.log("Custom order inquiry logged locally.");
  }

  // Build formatted WhatsApp message
  const storePhone = process.env.STORE_NUMBER || "923218865127";
  const messageLines = [
    `*CUSTOM ORDER INQUIRY*`,
    ``,
    `*Customer Details:*`,
    `- Name: ${input.name}`,
    `- Email: ${input.email || user.email}`,
    `- Phone: ${input.phone}`,
    `- Shipping Address: ${input.address}, ${input.city}${input.state ? `, ${input.state}` : ""}`,
    ``,
    `*Product Details:*`,
    `- Details: ${detailsOnWhatsApp ? "Already provided on WhatsApp above" : input.customText}`,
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
  } catch {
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

  // 3. Saved address book entry — carries the customer's real shipping details
  const { data: savedAddress } = await admin
    .from("user_addresses")
    .select("auth_user_id, full_name, phone, email, address_line_1, city, state")
    .ilike("email", cleanEmail)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (savedAddress) {
    return {
      found: true,
      source: "saved_address",
      customerId: savedAddress.auth_user_id || null,
      name: savedAddress.full_name || "",
      email: savedAddress.email || cleanEmail,
      phone: savedAddress.phone || "",
      address: savedAddress.address_line_1 || "",
      city: savedAddress.city || "",
      state: savedAddress.state || "",
    };
  }

  // 4. Registered account that has never saved an address
  const user = await getAuthUserByEmail(admin, cleanEmail);

  if (user) {
    return {
      found: true,
      source: "user_profile",
      customerId: user.id,
      name: user.fullName,
      email: user.email || cleanEmail,
      phone: "",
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
