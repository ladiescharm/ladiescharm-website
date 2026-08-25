export const maxDuration = 30;

import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

/** Reports every daraz_ids row marked "listed" and whether the product it
 * points at still exists — surfaces stale listings after manual deletes. */
export async function POST() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: listed, error } = await admin
      .from("daraz_ids")
      .select("daraz_id, status, listed_product_id")
      .eq("status", "listed")
      .order("daraz_id");
    if (error) throw error;

    // One pass: which linked products are still alive?
    const productIds = (listed ?? [])
      .map((r) => r.listed_product_id)
      .filter((id): id is number => id != null);
    const { data: alive } = await admin
      .from("products")
      .select("id")
      .in("id", productIds.length > 0 ? productIds : [-1]);
    const aliveIds = new Set((alive ?? []).map((p) => p.id));

    const rows = (listed ?? []).map((r) => ({
      daraz_id: r.daraz_id,
      status: r.status,
      listed_product_id: r.listed_product_id,
      product_exists: r.listed_product_id != null && aliveIds.has(r.listed_product_id),
    }));

    return Response.json({ rows });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Check failed" },
      { status: 500 }
    );
  }
}
