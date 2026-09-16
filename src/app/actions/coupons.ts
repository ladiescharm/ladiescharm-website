"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { DiscountType, DiscountActivationMode } from "@/app/admin/discounts/actions";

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
  id?: number;
  code?: string;
  discount_type?: DiscountType;
  discount_value?: number;
  min_order_value?: number;
  is_active?: boolean;
  start_date?: string;
  end_date?: string;
  usage_limit?: number | null;
  activation_mode?: DiscountActivationMode;
  event_window_days?: number | null;
}

// ── Sales singleton reads ─────────────────────────────────────────────────
// Two separate singleton tables — a storewide sale is never keyed by a
// code, a signup discount always is, so there's no shared shape to fold
// them into a single "sales" row type.

interface SignupDiscountRow {
  code: string;
  discount_percent: number;
  is_active: boolean;
  max_uses_per_user: number | null;
  starts_at: string;
}

interface StoreSaleRow {
  name: string;
  discount_percent: number;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
}

async function getSignupDiscountRow(): Promise<SignupDiscountRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("signup_discounts")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error || !data || !data.code) return null;
  return data as unknown as SignupDiscountRow;
}

/**
 * The signup-reward singleton (code + percent + per-user limit). Replaces the
 * old hardcoded CHARM15. Called from client components to render the promo
 * chip, popup, and checkout — so it must be a server action, not a lib fn.
 */
export async function getSignupDiscount(): Promise<{
  code: string;
  discountPercent: number;
  isActive: boolean;
  maxUsesPerUser: number;
} | null> {
  const row = await getSignupDiscountRow();
  if (!row) return null;
  return {
    code: row.code!,
    discountPercent: row.discount_percent,
    isActive: row.is_active,
    maxUsesPerUser: row.max_uses_per_user ?? 3,
  };
}

/**
 * The currently-live store-wide sale singleton, or null. A store-wide sale is
 * live when its row exists, `is_active`, and `now` is within starts_at..ends_at.
 */
export async function getLiveStoreSale(): Promise<{
  name: string;
  discountPercent: number;
  endsAt: string;
} | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("store_sales")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as StoreSaleRow;
  if (!row.is_active) return null;
  const now = Date.now();
  if (new Date(row.starts_at).getTime() > now) return null;
  if (row.ends_at && new Date(row.ends_at).getTime() < now) return null;
  return {
    name: row.name,
    discountPercent: row.discount_percent,
    endsAt: row.ends_at ?? new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

// ── Coupon validation ─────────────────────────────────────────────────────

export async function validateCouponCode(
  input: ValidateCouponInput
): Promise<CouponValidationResult> {
  const code = input.code.trim().toUpperCase();
  if (!code) {
    return { valid: false, message: "Please enter a coupon code." };
  }

  const signup = await getSignupDiscountRow();

  // Signup reward — matched by the singleton's code (no longer hardcoded).
  const isSignupCode = signup !== null && code === (signup.code ?? "").toUpperCase();

  // Only real, non-anonymous accounts can use the signup reward.
  if (isSignupCode && input.isAnonymous) {
    return {
      valid: false,
      message: `${code} is for signed-up customers. Sign up for an account to collect it.`,
    };
  }

  const admin = createAdminClient();

  let discountCodeData: DiscountCodeData | null = null;
  let maxUsesPerUser: number | null = null;

  if (isSignupCode) {
    if (signup.is_active === false) {
      return { valid: false, message: "This offer is no longer active." };
    }
    discountCodeData = {
      code: signup.code!,
      discount_type: "percentage",
      discount_value: signup.discount_percent,
      min_order_value: 0,
      is_active: true,
      start_date: signup.starts_at,
    };
    maxUsesPerUser = signup.max_uses_per_user ?? 3;
  } else {
    const { data: dbCode, error: fetchErr } = await admin
      .from("discount_codes")
      .select("*")
      .ilike("code", code)
      .maybeSingle();

    if (fetchErr) {
      console.warn("[Coupon] Warning querying discount_codes table:", fetchErr.message);
    }

    if (dbCode) discountCodeData = dbCode;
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

  // Enforce customer usage limit — signup reward uses its singleton limit
  // (default 3), regular codes use their usage_limit.
  const effectiveMaxUses = isSignupCode ? maxUsesPerUser : (discountCodeData.usage_limit ?? null);

  let usesCount = 0;
  if (effectiveMaxUses !== null) {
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

    if (usesCount >= effectiveMaxUses) {
      return {
        valid: false,
        message: `You have reached the maximum limit of ${effectiveMaxUses} uses for code ${code}.`,
        usesCount,
        maxUsesPerUser: isSignupCode ? (effectiveMaxUses ?? undefined) : undefined,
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
    maxUsesPerUser: isSignupCode ? (effectiveMaxUses ?? undefined) : undefined,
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