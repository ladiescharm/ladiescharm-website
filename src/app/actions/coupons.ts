"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import type { DiscountType } from "@/app/admin/discounts/actions";

export type DiscountKind = "promo_code" | "signup_reward";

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
  kind?: DiscountKind;
  code?: string;
  discountType?: DiscountType;
  discountValue?: number | null;
  discountAmount?: number;
  message?: string;
  usesCount?: number;
  maxUsesPerUser?: number;
}

interface ResolvedDiscount {
  kind: DiscountKind;
  code: string;
  discount_type: DiscountType;
  discount_value: number | null;
  min_order_value: number;
  is_active: boolean;
  start_date: string | null;
  end_date: string | null;
  usage_limit: number | null;
}

// ── Singleton reads ────────────────────────────────────────────────────────

interface DbSignupReward {
  id: number;
  code: string;
  discount_percent: number;
  is_active: boolean;
  max_uses_per_user: number;
}

async function getSignupRewardRow(): Promise<DbSignupReward | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("signup_rewards")
    .select("id, code, discount_percent, is_active, max_uses_per_user")
    .eq("id", 1)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as DbSignupReward;
}

interface DbStoreSale {
  id: number;
  name: string;
  discount_percent: number;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
}

async function getStoreSaleRow(): Promise<DbStoreSale | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("store_sales")
    .select("id, name, discount_percent, is_active, starts_at, ends_at")
    .eq("id", 1)
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as DbStoreSale;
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
  const row = await getSignupRewardRow();
  if (!row) return null;
  return {
    code: row.code,
    discountPercent: row.discount_percent,
    isActive: row.is_active,
    maxUsesPerUser: row.max_uses_per_user,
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
  const row = await getStoreSaleRow();
  if (!row || !row.is_active) return null;
  const now = Date.now();
  if (new Date(row.starts_at).getTime() > now) return null;
  if (row.ends_at && new Date(row.ends_at).getTime() < now) return null;
  return {
    name: row.name,
    discountPercent: row.discount_percent,
    endsAt: row.ends_at ?? new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

// ── Resolution ─────────────────────────────────────────────────────────────

/**
 * Find a code's canonical definition. Promo codes live in discount_codes;
 * the signup reward lives in the signup_rewards singleton. Run before any
 * validation so both kinds share the same rule pipeline.
 */
export async function resolveDiscountCode(code: string): Promise<ResolvedDiscount | null> {
  const signup = await getSignupRewardRow();
  if (signup && code === signup.code.toUpperCase()) {
    return {
      kind: "signup_reward",
      code: signup.code,
      discount_type: "percentage",
      discount_value: signup.discount_percent,
      min_order_value: 0,
      is_active: signup.is_active,
      start_date: null,
      end_date: null,
      usage_limit: signup.max_uses_per_user,
    };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("discount_codes")
    .select("*")
    .ilike("code", code)
    .maybeSingle();
  if (error) {
    console.warn("[Coupon] Warning querying discount_codes table:", error.message);
    return null;
  }
  if (!data) return null;

  if (data.discount_type === "free_shipping") return null;

  return {
    kind: "promo_code",
    code: data.code,
    discount_type: data.discount_type,
    discount_value: data.discount_value,
    min_order_value: data.min_order_value ?? 0,
    is_active: data.is_active,
    start_date: data.start_date,
    end_date: data.end_date,
    usage_limit: data.usage_limit ?? null,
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

  const discount = await resolveDiscountCode(code);
  if (!discount) {
    return { valid: false, message: "Invalid promo code." };
  }

  // Only real, non-anonymous accounts can use the signup reward.
  if (discount.kind === "signup_reward" && input.isAnonymous) {
    return {
      valid: false,
      message: `${code} is for signed-up customers. Sign up for an account to collect it.`,
    };
  }

  if (discount.is_active === false) {
    return { valid: false, message: "This coupon code is no longer active." };
  }

  const now = new Date();
  if (discount.start_date && new Date(discount.start_date) > now) {
    return { valid: false, message: "This coupon code is not active yet." };
  }

  if (discount.end_date && new Date(discount.end_date) < now) {
    return { valid: false, message: "This coupon code has expired." };
  }

  if (discount.min_order_value && input.subtotal < discount.min_order_value) {
    return {
      valid: false,
      message: `Minimum order amount of Rs. ${discount.min_order_value.toLocaleString()} required for this coupon.`,
    };
  }

  // Enforce per-customer usage limit. Historical usage is counted from
  // orders rows that applied this code/sale (orders.discount_code snapshot).
  let usesCount = 0;
  if (discount.usage_limit !== null) {
    let query = adminCountQuery(discount.code);

    const conditions: string[] = [];
    if (input.userId) conditions.push(`customer_id.eq.${input.userId}`);
    if (input.email && input.email.trim()) conditions.push(`contact_email.ilike.${input.email.trim()}`);
    if (input.phone && input.phone.trim()) conditions.push(`contact_phone.eq.${input.phone.trim()}`);

    // Status guard — only settled orders count against the limit, so a
    // cancelled/failed attempt doesn't burn the shopper's usage.
    query = query.in("status", ["confirmed", "processing", "shipped", "delivered"]);

    if (conditions.length > 0) {
      query = query.or(conditions.join(","));
    }
    const { count, error: countErr } = await query;
    if (!countErr && count !== null) {
      usesCount = count;
    }

    if (usesCount >= discount.usage_limit) {
      return {
        valid: false,
        message: `You have reached the maximum limit of ${discount.usage_limit} uses for code ${code}.`,
        usesCount,
        maxUsesPerUser: discount.kind === "signup_reward" ? discount.usage_limit : undefined,
        kind: discount.kind,
      };
    }
  }

  const discountAmount = calculateDiscountAmount(discount, input.subtotal);

  return {
    valid: true,
    kind: discount.kind,
    code: discount.code,
    discountType: discount.discount_type,
    discountValue: discount.discount_value,
    discountAmount,
    usesCount,
    maxUsesPerUser: discount.kind === "signup_reward" ? discount.usage_limit ?? undefined : undefined,
    message: `Coupon ${discount.code} applied!`,
  };
}

function adminCountQuery(code: string) {
  const admin = createAdminClient();
  return admin
    .from("orders")
    .select("id", { count: "exact" })
    .ilike("discount_code", code);
}

function calculateDiscountAmount(discount: ResolvedDiscount, subtotal: number): number {
  if (discount.discount_type === "percentage") {
    return Math.round((subtotal * (discount.discount_value || 0)) / 100);
  }
  return Math.min(subtotal, discount.discount_value || 0);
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
 * Public lookup — given a code string, find it in discount_codes or
 * signup_rewards and return enough info to render a shareable popup.
 * Returns null if the code doesn't exist or isn't active.
 */
export async function lookupDiscountCode(code: string): Promise<{
  code: string;
  type: "promo" | "signup";
  discountType: string;
  discountValue: number | null;
  discountPercent: number | null;
  minOrderValue: number | null;
  endDate: string | null;
} | null> {
  const admin = createAdminClient();
  const normalized = code.trim().toUpperCase();

  // Check promo codes first
  const { data: promo } = await admin
    .from("discount_codes")
    .select("code, discount_type, discount_value, min_order_value, end_date, is_active")
    .ilike("code", normalized)
    .maybeSingle();

  if (promo?.is_active) {
    const expired = promo.end_date && new Date(promo.end_date) < new Date();
    if (!expired) {
      return {
        code: promo.code,
        type: "promo",
        discountType: promo.discount_type,
        discountValue: promo.discount_value,
        discountPercent: promo.discount_type === "percentage" ? promo.discount_value : null,
        minOrderValue: promo.min_order_value,
        endDate: promo.end_date,
      };
    }
  }

  // Check signup rewards
  const { data: signup } = await admin
    .from("signup_rewards")
    .select("code, discount_percent, is_active")
    .ilike("code", normalized)
    .maybeSingle();

  if (signup?.is_active) {
    return {
      code: signup.code,
      type: "signup",
      discountType: "percentage",
      discountValue: null,
      discountPercent: signup.discount_percent,
      minOrderValue: null,
      endDate: null,
    };
  }

  return null;
}

/**
 * Public read — returns the admin-configured referral link config
 * (what discount is shown when someone visits /?r=c).
 */
export async function getReferralLinkConfig(): Promise<{
  type: "signup" | "store_sale" | "shipping" | "promo";
  code: string | null;
} | null> {
  const admin = createAdminClient();
  try {
    const { data } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", "referral_link_config")
      .maybeSingle();
    if (!data?.value) return null;
    return JSON.parse(data.value);
  } catch {
    return null;
  }
}

/**
 * Resolve a referral link config into popup-ready data.
 * For promo/signup: looks up the code in discount_codes/signup_rewards.
 * For store_sale: reads the store_sales singleton.
 * For shipping: returns a static shipping discount object.
 */
export async function resolveReferralConfig(config: {
  type: string;
  code: string | null;
}): Promise<{
  code: string | null;
  type: "promo" | "signup" | "store_sale" | "shipping";
  discountType: string;
  discountValue: number | null;
  discountPercent: number | null;
  minOrderValue: number | null;
  endDate: string | null;
  saleName?: string;
} | null> {
  const admin = createAdminClient();

  if (config.type === "promo" && config.code) {
    return lookupDiscountCode(config.code);
  }

  if (config.type === "signup" && config.code) {
    return lookupDiscountCode(config.code);
  }

  if (config.type === "store_sale") {
    const { data } = await admin
      .from("store_sales")
      .select("name, discount_percent, is_active, starts_at, ends_at")
      .eq("id", 1)
      .maybeSingle();

    if (!data?.is_active) return null;
    const now = Date.now();
    if (new Date(data.starts_at).getTime() > now) return null;
    if (data.ends_at && new Date(data.ends_at).getTime() < now) return null;

    return {
      code: null,
      type: "store_sale",
      discountType: "percentage",
      discountValue: null,
      discountPercent: data.discount_percent,
      minOrderValue: null,
      endDate: data.ends_at,
      saleName: data.name,
    };
  }

  if (config.type === "shipping") {
    return {
      code: null,
      type: "shipping",
      discountType: "free_shipping",
      discountValue: null,
      discountPercent: null,
      minOrderValue: null,
      endDate: null,
    };
  }

  return null;
}