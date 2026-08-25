"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { requireAdmin } from "../actions";

export type DiscountType = "percentage" | "fixed_amount" | "free_shipping";

export type DiscountActivationMode = "fixed_duration" | "event_based";

export interface DiscountCodeInput {
  code: string;
  discountType: DiscountType;
  discountValue: number | null;
  minOrderValue: number | null;
  startDate: string; // ISO timestamp
  endDate: string | null; // ISO timestamp
  usageLimit: number | null;
  isActive: boolean;
  activationMode: DiscountActivationMode;
  // Required when activationMode is "event_based" -- days each customer
  // gets, counted from their own first use. Null for fixed_duration.
  eventWindowDays: number | null;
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
      // A free-shipping code doesn't use a numeric value — force it to
      // null regardless of what the client sent, so stale form state
      // can't leak a stray value into the row.
      discount_value: input.discountType === "free_shipping" ? null : input.discountValue,
      min_order_value: input.minOrderValue,
      start_date: input.startDate,
      end_date: input.endDate,
      usage_limit: input.usageLimit,
      is_active: input.isActive,
      activation_mode: input.activationMode,
      // Force null for fixed_duration regardless of stale form state,
      // same reasoning as the free_shipping guard above.
      event_window_days: input.activationMode === "event_based" ? input.eventWindowDays : null,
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
      discount_value: input.discountType === "free_shipping" ? null : input.discountValue,
      min_order_value: input.minOrderValue,
      start_date: input.startDate,
      end_date: input.endDate,
      usage_limit: input.usageLimit,
      is_active: input.isActive,
      activation_mode: input.activationMode,
      event_window_days: input.activationMode === "event_based" ? input.eventWindowDays : null,
    })
    .eq("id", discountId);

  if (error) return { error: error.message };
  return { discountId };
}

// ── Delete ────────────────────────────────────────────────────────────────

export async function deleteDiscountCode(discountId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  // orders.discount_code_id has "on delete set null", so this is always
  // safe -- past orders keep their discount_amount, they just lose the
  // reference to which code caused it.
  const { error } = await admin.from("discount_codes").delete().eq("id", discountId);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Read (list) ───────────────────────────────────────────────────────────

export async function getAdminDiscountCodes() {
  await requireAdmin();
  const admin = createAdminClient();

  const [{ data, error }, { data: uses }] = await Promise.all([
    admin.from("discount_codes").select("*").order("created_at", { ascending: false }),
    admin.from("discount_code_uses").select("discount_code"),
  ]);

  if (error) return { error: error.message, discountCodes: [] };

  // discount_codes has no times_used column in the live DB; real redemption
  // counts come from discount_code_uses rows written at checkout.
  const usageCounts: Record<string, number> = {};
  for (const u of uses ?? []) {
    const code = String((u as { discount_code?: string }).discount_code ?? "").toUpperCase();
    if (code) usageCounts[code] = (usageCounts[code] ?? 0) + 1;
  }

  return {
    discountCodes: (data ?? []).map((d: { code: string } & Record<string, unknown>) => ({
      ...d,
      times_used: usageCounts[String(d.code).toUpperCase()] ?? 0,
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

// ── Read (activation stats, event-based codes only) ─────────────────────

export async function getDiscountCodeActivationStats(discountId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error, count } = await admin
    .from("discount_code_activations")
    .select("auth_user_id, activated_at, expires_at", { count: "exact" })
    .eq("discount_code_id", discountId)
    .order("activated_at", { ascending: false });

  if (error) return { error: error.message, activations: [], totalCount: 0 };

  const now = new Date();
  const activeCount = (data ?? []).filter(a => !a.expires_at || new Date(a.expires_at) > now).length;

  return { activations: data ?? [], totalCount: count ?? 0, activeCount };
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
    const allowed = ["percentage", "fixed_amount", "free_shipping"];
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
