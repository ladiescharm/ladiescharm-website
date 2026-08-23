// Allow up to 5 min on Vercel (Pro plan) — catalog walk included.
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { syncListedProductStock } from "@/lib/daraz-sync";

/**
 * POST /api/admin/daraz/sync-stock — pulls the Daraz catalog and pushes
 * each item's total sellable stock onto its linked website product
 * (products.daraz_id). Returns per-product diffs.
 */
export async function POST() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await syncListedProductStock();
    return NextResponse.json(result);
  } catch (err) {
    console.error("[Daraz Stock Sync] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Stock sync failed" },
      { status: err instanceof Error && err.message.includes("authorize") ? 400 : 502 }
    );
  }
}
