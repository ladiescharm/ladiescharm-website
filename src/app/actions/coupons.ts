"use server";

import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/utils/supabase/admin";
import type { DiscountType } from "@/app/admin/discounts/actions";
import { findBreachedLimit, getCouponUsage } from "@/lib/coupon-usage";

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
  /** True when the code is invalid because a usage limit was hit. */
  exhausted?: boolean;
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
  max_uses_per_user: number | null;
}

// ── Singleton reads ────────────────────────────────────────────────────────

interface DbSignupReward {
  code: string;
  discount_percent: number | null;
  is_active: boolean;
  max_uses_per_user: number | null;
}

async function getSignupRewardRow(): Promise<DbSignupReward | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("discount_codes")
    .select("code, discount_value, is_active, max_uses_per_user")
    .eq("requires_account", true)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return {
    code: data.code,
    discount_percent: data.discount_value,
    is_active: data.is_active,
    max_uses_per_user: data.max_uses_per_user,
  };
}

interface DbStoreSale {
  id: number;
  name: string;
  discount_percent: number;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
}

const getCachedStoreSaleRow = unstable_cache(
  async (): Promise<DbStoreSale | null> => {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("store_sales")
      .select("id, name, discount_percent, is_active, starts_at, ends_at")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return null;
    return data as unknown as DbStoreSale;
  },
  ["store-sale"],
  { tags: ["store-sales"], revalidate: 60 }
);

async function getStoreSaleRow(): Promise<DbStoreSale | null> {
  return getCachedStoreSaleRow();
}

/**
 * The signup-reward singleton (code + percent + per-user limit). Replaces the
 * old hardcoded CHARM15. Called from client components to render the promo
 * chip, popup, and checkout — so it must be a server action, not a lib fn.
 * (Lives in discount_codes flagged requires_account.)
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
    discountPercent: row.discount_percent ?? 0,
    isActive: row.is_active,
    maxUsesPerUser: row.max_uses_per_user ?? 0,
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
 * Find a code's canonical definition. Promo codes and the signup reward both
 * live in discount_codes (the signup row is flagged requires_account). Run
 * before any validation so both kinds share the same rule pipeline.
 */
export async function resolveDiscountCode(code: string): Promise<ResolvedDiscount | null> {
  const admin = createAdminClient();
  const normalized = code.trim().toUpperCase();
  const { data, error } = await admin
    .from("discount_codes")
    .select("*")
    .eq("code", normalized)
    .maybeSingle();
  if (error) {
    console.warn("[Coupon] Warning querying discount_codes table:", error.message);
    return null;
  }
  if (!data) return null;

  // Defence in depth for rows that pre-date the discount_codes CHECKs.
  const value = Number(data.discount_value);
  if (!(value > 0)) return null;
  if (data.discount_type === "percentage" && value > 100) return null;

  return {
    kind: data.requires_account ? "signup_reward" : "promo_code",
    code: data.code,
    discount_type: data.discount_type,
    discount_value: data.discount_value,
    min_order_value: data.min_order_value ?? 0,
    is_active: data.is_active,
    start_date: data.start_date,
    end_date: data.end_date,
    usage_limit: data.usage_limit ?? null,
    max_uses_per_user: data.max_uses_per_user ?? null,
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

  // Enforce usage limits. Counts come from the order_discounts ledger via the
  // coupon_use_counts SQL function (settled orders + pending ones from the last
  // hour). If the count can't be read we fail CLOSED — a broken lookup must not
  // silently switch the limits off.
  let usesCount = 0;
  const hasLimit =
    (discount.usage_limit != null && discount.usage_limit > 0) ||
    (discount.max_uses_per_user != null && discount.max_uses_per_user > 0);

  if (hasLimit) {
    const usage = await getCouponUsage({
      code: discount.code,
      userId: input.userId,
      email: input.email,
      phone: input.phone,
    });
    if (!usage) {
      return { valid: false, message: "We couldn't verify this code right now. Please try again in a moment." };
    }
    usesCount = usage.perUser;

    const breached = findBreachedLimit(usage, {
      usageLimit: discount.usage_limit,
      maxUsesPerUser: discount.max_uses_per_user,
    });
    if (breached === "global") {
      return {
        valid: false,
        exhausted: true,
        message: `Code ${code} has reached its maximum number of uses.`,
        usesCount: usage.total,
        kind: discount.kind,
      };
    }
    if (breached === "per_user") {
      return {
        valid: false,
        exhausted: true,
        message: `You have reached the maximum limit of ${discount.max_uses_per_user} uses for code ${code}.`,
        usesCount: usage.perUser,
        maxUsesPerUser: discount.max_uses_per_user ?? undefined,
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
    maxUsesPerUser: discount.max_uses_per_user ?? undefined,
    message: `Coupon ${discount.code} applied!`,
  };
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
    // A huge subtotal so the minimum-order rule can't mask a usage-limit hit.
    const res = await validateCouponCode({
      code,
      subtotal: Number.MAX_SAFE_INTEGER,
      userId,
      email,
      phone,
      isAnonymous: false,
    });
    return res.exhausted === true;
  } catch {
    return false;
  }
}

/**
 * Public lookup — given a code string, find it in discount_codes and return
 * enough info to render a shareable popup. Returns null if the code doesn't
 * exist or isn't active.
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

  const { data: promo } = await admin
    .from("discount_codes")
    .select("code, discount_type, discount_value, min_order_value, end_date, is_active, requires_account")
    .eq("code", normalized)
    .maybeSingle();

  if (promo?.is_active) {
    const expired = promo.end_date && new Date(promo.end_date) < new Date();
    if (!expired) {
      return {
        code: promo.code,
        type: promo.requires_account ? "signup" : "promo",
        discountType: promo.discount_type,
        discountValue: promo.discount_value,
        discountPercent: promo.discount_type === "percentage" ? promo.discount_value : null,
        minOrderValue: promo.min_order_value,
        endDate: promo.end_date,
      };
    }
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
 * For promo/signup: looks up the code in discount_codes.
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