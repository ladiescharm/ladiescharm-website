"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";
import { mergeShippingConfig } from "@/lib/shipping";

export type DiscountType = "percentage" | "fixed_amount";

export interface DiscountCodeInput {
  code: string;
  discountType: DiscountType;
  discountValue: number | null;
  minOrderValue: number | null;
  startDate: string; // ISO timestamp
  endDate: string | null; // ISO timestamp
  usageLimit: number | null;
  isActive: boolean;
}

function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

// ── Create ────────────────────────────────────────────────────────────────

export async function createDiscountCode(input: DiscountCodeInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const code = normalizeCode(input.code);
  if (!code) return { error: "Code is required" };

  // discount_codes.code has no unique constraint at the DB level, so
  // uniqueness (case-insensitive) is enforced here instead.
  const { data: existing } = await admin
    .from("discount_codes")
    .select("id")
    .ilike("code", code)
    .maybeSingle();
  if (existing) return { error: "A discount code with this code already exists" };

  const { data, error } = await admin
    .from("discount_codes")
    .insert({
      code,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      min_order_value: input.minOrderValue,
      start_date: input.startDate,
      end_date: input.endDate,
      usage_limit: input.usageLimit,
      is_active: input.isActive,
    })
    .select("id")
    .single();

  if (error || !data) return { error: error?.message ?? "Failed to create discount code" };
  return { discountId: data.id };
}

// ── Update ────────────────────────────────────────────────────────────────

export async function updateDiscountCode(discountId: number, input: DiscountCodeInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const code = normalizeCode(input.code);
  if (!code) return { error: "Code is required" };

  const { data: existing } = await admin
    .from("discount_codes")
    .select("id")
    .ilike("code", code)
    .neq("id", discountId)
    .maybeSingle();
  if (existing) return { error: "A discount code with this code already exists" };

  const { error } = await admin
    .from("discount_codes")
    .update({
      code,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      min_order_value: input.minOrderValue,
      start_date: input.startDate,
      end_date: input.endDate,
      usage_limit: input.usageLimit,
      is_active: input.isActive,
    })
    .eq("id", discountId);

  if (error) return { error: error.message };
  return { discountId };
}

// ── Delete ────────────────────────────────────────────────────────────────

export async function deleteDiscountCode(discountId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  // orders.discount_code is a snapshot column, so deleting a code never loses
  // a past order's discount attribution.
  const { error } = await admin.from("discount_codes").delete().eq("id", discountId);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Read (list) ───────────────────────────────────────────────────────────

export async function getAdminDiscountCodes() {
  await requireAdmin();
  const admin = createAdminClient();

  const [{ data, error }, { data: orders }] = await Promise.all([
    admin.from("discount_codes").select("*").order("created_at", { ascending: false }),
    admin.from("orders").select("discount_code").not("discount_code", "is", null),
  ]);

  if (error) return { error: error.message, discountCodes: [] };

  // Redemption counts come from orders rows (orders.discount_code snapshot),
  // bucketed case-insensitively by code.
  const usageCounts: Record<string, number> = {};
  for (const o of orders ?? []) {
    const code = (o as { discount_code?: string }).discount_code?.toUpperCase();
    if (code) usageCounts[code] = (usageCounts[code] ?? 0) + 1;
  }

  return {
    discountCodes: (data ?? []).map((d: { id: number; code: string } & Record<string, unknown>) => ({
      ...d,
      times_used: usageCounts[String(d.code ?? "").toUpperCase()] ?? 0,
    })),
  };
}

// ── Read (single, for edit) ─────────────────────────────────────────────

export async function getAdminDiscountCodeForEdit(discountId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("discount_codes")
    .select("*")
    .eq("id", discountId)
    .single();

  if (error || !data) return { error: error?.message ?? "Discount code not found" };
  return { discountCode: data };
}

// ── Inline cell updates (data grid) ──────────────────────────────────────────

export interface DiscountCellPatch {
  code?: string;
  discount_type?: string;
  discount_value?: number | null;
  min_order_value?: number | null;
  usage_limit?: number | null;
  start_date?: string;
  end_date?: string | null;
  is_active?: boolean;
}

export async function updateDiscountCells(discountId: number, patch: DiscountCellPatch) {
  await requireAdmin();
  const admin = createAdminClient();

  const updates: Record<string, unknown> = {};
  if (patch.code !== undefined) {
    const code = normalizeCode(patch.code);
    if (!code) return { error: "Code can't be empty" };
    updates.code = code;
  }
  if (patch.discount_type !== undefined) {
    const allowed = ["percentage", "fixed_amount"];
    if (!allowed.includes(patch.discount_type)) return { error: "Invalid discount type" };
    updates.discount_type = patch.discount_type;
  }
  if (patch.discount_value !== undefined) {
    const v = patch.discount_value;
    if (v !== null && (!Number.isFinite(Number(v)) || Number(v) < 0)) return { error: "Invalid value" };
    updates.discount_value = v === null ? null : Number(v);
  }
  if (patch.min_order_value !== undefined) {
    const v = patch.min_order_value;
    updates.min_order_value = v === null || Number(v) <= 0 ? null : Number(v);
  }
  if (patch.usage_limit !== undefined) {
    const v = patch.usage_limit;
    updates.usage_limit = v === null || Number(v) <= 0 ? null : Math.trunc(Number(v));
  }
  if (patch.start_date !== undefined) {
    const d = new Date(patch.start_date);
    if (isNaN(d.getTime())) return { error: "Invalid start date" };
    updates.start_date = d.toISOString();
  }
  if (patch.end_date !== undefined) {
    if (!patch.end_date) {
      updates.end_date = null;
    } else {
      const d = new Date(patch.end_date);
      if (isNaN(d.getTime())) return { error: "Invalid end date" };
      updates.end_date = d.toISOString();
    }
  }
  if (patch.is_active !== undefined) updates.is_active = patch.is_active;

  if (Object.keys(updates).length === 0) return { success: true };

  const { error } = await admin.from("discount_codes").update(updates).eq("id", discountId);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Singleton toggles (signup reward + store-wide sale) ──────────────────────

export async function getDiscountToggles() {
  await requireAdmin();
  const admin = createAdminClient();

  const [signup, sale] = await Promise.all([
    admin
      .from("signup_rewards")
      .select("code, discount_percent, is_active, max_uses_per_user")
      .eq("id", 1)
      .maybeSingle(),
    admin
      .from("store_sales")
      .select("name, discount_percent, is_active, starts_at, ends_at")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  return {
    signupReward: signup.data ?? null,
    storeSale: sale.data ?? null,
  };
}

export async function setSignupRewardActive(active: boolean) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from("signup_rewards").update({ is_active: active }).eq("id", 1);
  if (error) return { error: error.message };
  return { success: true };
}

export async function setStoreSaleActive(active: boolean) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from("store_sales").update({ is_active: active }).eq("id", 1);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Singleton updates (signup reward + store-wide sale) ──────────────────────

export interface SignupRewardInput {
  code: string;
  discountPercent: number;
  maxUsesPerUser: number;
  isActive: boolean;
}

export async function updateSignupReward(input: SignupRewardInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const code = normalizeCode(input.code);
  if (!code) return { error: "Code is required" };
  if (input.discountPercent < 0 || input.discountPercent > 100) return { error: "Discount percent must be 0–100" };
  if (input.maxUsesPerUser < 1) return { error: "Max uses per user must be at least 1" };

  const { data: existing } = await admin
    .from("signup_rewards")
    .select("id")
    .ilike("code", code)
    .neq("id", 1)
    .maybeSingle();
  if (existing) return { error: "Another signup reward already uses this code" };

  const { error } = await admin
    .from("signup_rewards")
    .update({
      code,
      discount_percent: input.discountPercent,
      max_uses_per_user: input.maxUsesPerUser,
      is_active: input.isActive,
    })
    .eq("id", 1);

  if (error) return { error: error.message };
  return { success: true };
}

export interface StoreSaleInput {
  name: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string | null;
  isActive: boolean;
}

export async function updateStoreSale(input: StoreSaleInput) {
  await requireAdmin();
  const admin = createAdminClient();

  if (!input.name.trim()) return { error: "Sale name is required" };
  if (input.discountPercent < 0 || input.discountPercent > 100) return { error: "Discount percent must be 0–100" };

  const { error } = await admin
    .from("store_sales")
    .update({
      name: input.name.trim(),
      discount_percent: input.discountPercent,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      is_active: input.isActive,
    })
    .eq("id", 1);

  if (error) return { error: error.message };
  return { success: true };
}

// ── Shipping discount thresholds ────────────────────────────────────────────

const SHIPPING_CONFIG_KEY = "postex_shipping_config";

export async function getShippingDiscounts() {
  await requireAdmin();
  const admin = createAdminClient();

  try {
    const { data, error } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", SHIPPING_CONFIG_KEY)
      .maybeSingle();

    if (error || !data) return { freeShippingThreshold: 4000, discountShippingThreshold: 3000 };
    const config = mergeShippingConfig(JSON.parse(data.value));
    return {
      freeShippingThreshold: config.freeShippingThreshold,
      discountShippingThreshold: config.discountShippingThreshold,
    };
  } catch {
    return { freeShippingThreshold: 4000, discountShippingThreshold: 3000 };
  }
}

export interface ShippingDiscountsInput {
  freeShippingThreshold: number;
  discountShippingThreshold: number;
}

export async function updateShippingDiscounts(input: ShippingDiscountsInput) {
  await requireAdmin();
  const admin = createAdminClient();

  if (input.freeShippingThreshold < 0) return { error: "Free shipping threshold must be ≥ 0" };
  if (input.discountShippingThreshold < 0) return { error: "Discount threshold must be ≥ 0" };
  if (input.discountShippingThreshold >= input.freeShippingThreshold && input.freeShippingThreshold > 0) {
    return { error: "Discount threshold must be lower than free shipping threshold" };
  }

  try {
    const { data } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", SHIPPING_CONFIG_KEY)
      .maybeSingle();

    const current = data ? mergeShippingConfig(JSON.parse(data.value)) : mergeShippingConfig(null);
    const updated = {
      ...current,
      freeShippingThreshold: input.freeShippingThreshold,
      discountShippingThreshold: input.discountShippingThreshold,
    };

    const { error } = await admin
      .from("store_settings")
      .upsert({
        key: SHIPPING_CONFIG_KEY,
        value: JSON.stringify(updated),
        updated_at: new Date().toISOString(),
      });

    if (error) return { error: error.message };
    revalidatePath("/admin/settings");
    revalidatePath("/admin/discounts");
    revalidatePath("/checkout");
    return { success: true };
  } catch {
    return { error: "Failed to update shipping discounts" };
  }
}

// ── Referral link config (?r=c) ────────────────────────────────────────────

const REFERRAL_LINK_KEY = "referral_link_config";

export interface ReferralLinkConfig {
  type: "signup" | "store_sale" | "shipping" | "promo";
  code: string | null;
}

export async function getReferralLinkConfig(): Promise<ReferralLinkConfig | null> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data } = await admin
    .from("store_settings")
    .select("value")
    .eq("key", REFERRAL_LINK_KEY)
    .maybeSingle();

  if (!data?.value) return null;
  try {
    return JSON.parse(data.value);
  } catch {
    return null;
  }
}

export async function setReferralLinkConfig(config: ReferralLinkConfig) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: REFERRAL_LINK_KEY,
      value: JSON.stringify(config),
      updated_at: new Date().toISOString(),
    });

  if (error) return { error: error.message };
  revalidatePath("/admin/discounts");
  return { success: true };
}

export async function listReferralOptions() {
  await requireAdmin();
  const admin = createAdminClient();

  const [promos, signup, sale] = await Promise.all([
    admin
      .from("discount_codes")
      .select("code, discount_type, discount_value, is_active, end_date")
      .eq("is_active", true)
      .order("code"),
    admin
      .from("signup_rewards")
      .select("code, discount_percent, is_active")
      .eq("id", 1)
      .maybeSingle(),
    admin
      .from("store_sales")
      .select("name, discount_percent, is_active, starts_at, ends_at")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const options: { value: string; label: string; group: string }[] = [];

  // Signup Reward
  if (signup.data?.is_active) {
    options.push({
      value: "signup",
      label: `Signup Reward — ${signup.data.code} (${signup.data.discount_percent}% off)`,
      group: "Automatic Discounts",
    });
  }

  // Store-Wide Sale
  if (sale.data?.is_active) {
    const now = Date.now();
    const started = new Date(sale.data.starts_at).getTime() <= now;
    const ended = sale.data.ends_at && new Date(sale.data.ends_at).getTime() < now;
    if (started && !ended) {
      options.push({
        value: "store_sale",
        label: `Store-Wide Sale — ${sale.data.name} (${sale.data.discount_percent}% off, auto-applied)`,
        group: "Automatic Discounts",
      });
    }
  }

  // Shipping Discounts
  options.push({
    value: "shipping",
    label: "Shipping Discounts — threshold-based, auto-applied",
    group: "Automatic Discounts",
  });

  // Promo Codes
  for (const p of promos.data ?? []) {
    if (p.end_date && new Date(p.end_date) < new Date()) continue;
    const suffix =
      p.discount_type === "percentage" ? `${p.discount_value}% off` :
      p.discount_type === "free_shipping" ? "free shipping" :
      `Rs. ${p.discount_value} off`;
    options.push({
      value: `promo:${p.code}`,
      label: `${p.code} — ${suffix}`,
      group: "Promo Codes",
    });
  }

  return options;
}
