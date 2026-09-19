import { createAdminClient } from "@/utils/supabase/admin";

/**
 * Coupon redemption counts. The logic lives in SQL (coupon_use_counts /
 * coupon_usage_by_code — see docs/functions.sql) so validation, the post-insert
 * re-check in /api/checkout and the admin "Times Used" column all agree on what
 * counts: settled orders plus pending ones from the last hour.
 *
 * Deliberately NOT in a "use server" file — these must not be callable from the
 * browser. Every function returns null on error so callers can fail closed.
 */

export interface CouponUsage {
  /** Redemptions of the code by anyone. */
  total: number;
  /** Redemptions by this customer (matched on user id, email or phone). */
  perUser: number;
}

export interface CouponLimits {
  usageLimit: number | null;
  maxUsesPerUser: number | null;
}

/** The checkout form sends this when the customer leaves e-mail blank — it identifies nobody. */
const PLACEHOLDER_EMAIL = "noemail@example.com";

export async function getCouponUsage(input: {
  code: string;
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
}): Promise<CouponUsage | null> {
  const admin = createAdminClient();
  const email = input.email?.trim() || null;
  const { data, error } = await admin.rpc("coupon_use_counts", {
    p_code: input.code,
    p_user: input.userId ?? null,
    p_email: email && email.toLowerCase() !== PLACEHOLDER_EMAIL ? email : null,
    p_phone: input.phone?.trim() || null,
  });
  if (error) {
    console.error("[Coupon] coupon_use_counts failed:", error.message);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { total: Number(row?.total ?? 0), perUser: Number(row?.per_user ?? 0) };
}

/** Times used per code, for the admin grid. Keys are upper-case codes. */
export async function getCouponUsageByCode(): Promise<Record<string, number> | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("coupon_usage_by_code");
  if (error) {
    console.error("[Coupon] coupon_usage_by_code failed:", error.message);
    return null;
  }
  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as { code: string; uses: number | string }[]) {
    counts[row.code.toUpperCase()] = Number(row.uses);
  }
  return counts;
}

/**
 * Which limit (if any) the usage breaches. Before an order exists a code is
 * blocked once usage reaches the cap; after this order's ledger row is written
 * the count already includes it, so the cap may be met but not exceeded.
 */
export function findBreachedLimit(
  usage: CouponUsage,
  limits: CouponLimits,
  countIncludesThisOrder = false
): "global" | "per_user" | null {
  const slack = countIncludesThisOrder ? 1 : 0;
  if (limits.usageLimit != null && limits.usageLimit > 0 && usage.total >= limits.usageLimit + slack) {
    return "global";
  }
  if (limits.maxUsesPerUser != null && limits.maxUsesPerUser > 0 && usage.perUser >= limits.maxUsesPerUser + slack) {
    return "per_user";
  }
  return null;
}
