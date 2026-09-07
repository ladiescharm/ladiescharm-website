"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { DiscountType } from "@/app/admin/discounts/actions";

export interface ValidateCouponInput {
  code: string;
  subtotal: number;
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
  isAnonymous?: boolean;
}

export interface CouponValidationResult {
  valid: boolean;
  code?: string;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number;
  message?: string;
  usesCount?: number;
  maxUsesPerUser?: number;
}

interface DiscountCodeData {
  code?: string;
  discount_type?: DiscountType;
  discount_value?: number;
  min_order_value?: number;
  is_active?: boolean;
  start_date?: string;
  end_date?: string;
  usage_limit?: number | null;
}

export async function validateCouponCode(
  input: ValidateCouponInput
): Promise<CouponValidationResult> {
  const code = input.code.trim().toUpperCase();
  if (!code) {
    return { valid: false, message: "Please enter a coupon code." };
  }

  // CHARM15 (15% off first 3 orders) is a signup reward — only real,
  // non-anonymous accounts can use it. Anonymous guests must sign up first.
  if (code === "CHARM15" && input.isAnonymous) {
    return {
      valid: false,
      message: "CHARM15 is for signed-up customers. Sign up for an account to collect it.",
    };
  }

  const admin = createAdminClient();

  // Special hardcoded fallback support for CHARM15 if DB row doesn't exist yet
  let discountCodeData: DiscountCodeData | null = null;

  const { data: dbCode, error: fetchErr } = await admin
    .from("discount_codes")
    .select("*")
    .ilike("code", code)
    .maybeSingle();

  if (fetchErr) {
    console.warn("[Coupon] Warning querying discount_codes table:", fetchErr.message);
  }

  if (dbCode) {
    discountCodeData = dbCode;
  } else if (code === "CHARM15") {
    // Fallback default config for CHARM15
    discountCodeData = {
      code: "CHARM15",
      discount_type: "percentage",
      discount_value: 15,
      min_order_value: 0,
      is_active: true,
      start_date: new Date(0).toISOString(),
    };
  }

  if (!discountCodeData) {
    return { valid: false, message: "Invalid promo code." };
  }

  if (discountCodeData.is_active === false) {
    return { valid: false, message: "This coupon code is no longer active." };
  }

  const now = new Date();
  if (discountCodeData.start_date && new Date(discountCodeData.start_date) > now) {
    return { valid: false, message: "This coupon code is not active yet." };
  }

  if (discountCodeData.end_date && new Date(discountCodeData.end_date) < now) {
    return { valid: false, message: "This coupon code has expired." };
  }

  if (
    discountCodeData.min_order_value &&
    input.subtotal < discountCodeData.min_order_value
  ) {
    return {
      valid: false,
      message: `Minimum order amount of Rs. ${discountCodeData.min_order_value.toLocaleString()} required for this coupon.`,
    };
  }

  // Enforce customer usage limit for CHARM15 (3 times max per customer)
  let usesCount = 0;
  const isCharm15 = code === "CHARM15";
  const maxUses = isCharm15 ? 3 : discountCodeData.usage_limit ?? null;

  if (isCharm15 || maxUses) {
    // Query discount_code_uses table or orders table for match
    let query = admin.from("discount_code_uses").select("id", { count: "exact" }).ilike("discount_code", code);

    const conditions: string[] = [];
    if (input.userId) conditions.push(`user_id.eq.${input.userId}`);
    if (input.email && input.email.trim()) conditions.push(`contact_email.ilike.${input.email.trim()}`);
    if (input.phone && input.phone.trim()) conditions.push(`contact_phone.eq.${input.phone.trim()}`);

    if (conditions.length > 0) {
      query = query.or(conditions.join(","));
      const { count, error: countErr } = await query;
      if (!countErr && count !== null) {
        usesCount = count;
      }
    }

    if (maxUses !== null && usesCount >= maxUses) {
      return {
        valid: false,
        message: `You have reached the maximum limit of ${maxUses} uses for code ${code}.`,
        usesCount,
        maxUsesPerUser: maxUses,
      };
    }
  }

  // Calculate discount value
  let discountAmount = 0;
  if (discountCodeData.discount_type === "percentage") {
    discountAmount = Math.round((input.subtotal * (discountCodeData.discount_value || 0)) / 100);
  } else if (discountCodeData.discount_type === "fixed_amount") {
    discountAmount = Math.min(input.subtotal, discountCodeData.discount_value || 0);
  } else if (discountCodeData.discount_type === "free_shipping") {
    discountAmount = 0; // handled via free shipping
  }

  return {
    valid: true,
    code: discountCodeData.code,
    discountType: discountCodeData.discount_type,
    discountValue: discountCodeData.discount_value,
    discountAmount,
    usesCount,
    maxUsesPerUser: isCharm15 ? 3 : undefined,
    message: `Coupon ${discountCodeData.code} applied!`,
  };
}

export async function recordCouponUsage({
  code,
  userId,
  email,
  phone,
  orderId,
}: {
  code: string;
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
  orderId?: number | null;
}) {
  try {
    const admin = createAdminClient();
    await admin.from("discount_code_uses").insert({
      discount_code: code.trim().toUpperCase(),
      user_id: userId || null,
      contact_email: email || null,
      contact_phone: phone || null,
      order_id: orderId || null,
    });
  } catch (err) {
    console.error("[Coupon] Failed to record coupon usage in database:", err);
  }
}

export async function isCouponExhausted({
  code,
  userId,
  email,
  phone,
}: {
  code: string;
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
}): Promise<boolean> {
  try {
    const res = await validateCouponCode({
      code,
      subtotal: 1000,
      userId,
      email,
      phone,
    });
    if (res.usesCount !== undefined && res.maxUsesPerUser !== undefined) {
      return res.usesCount >= res.maxUsesPerUser;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Record a durable "collection" of a promo code for the signed-up user.
 * Anonymous users cannot collect (must sign up first). Stored in
 * user_discounts so the code shows up on the user's profile.
 */
export async function collectDiscountCode(code: string): Promise<{ ok?: boolean; error?: string }> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    return { error: "Sign up for an account to collect this code." };
  }

  const { error } = await supabase
    .from("user_discounts")
    .upsert(
      {
        user_id: user.id,
        code: code.trim().toUpperCase(),
      },
      { onConflict: "user_id,code", ignoreDuplicates: true }
    );

  if (error) {
    console.error("[Coupon] Failed to collect discount code:", error.message);
    return { error: "Could not collect this code." };
  }
  return { ok: true };
}

