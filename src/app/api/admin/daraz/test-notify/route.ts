// Allow up to 5 min on Vercel (Pro plan) — catalog walk included.
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchAllDarazProducts } from "@/lib/daraz";
import {
  recordPendingDarazIds,
  renderAndSendNewProductAsk,
  whatsappConfigured,
} from "@/lib/daraz-sync";

/**
 * Playground test: fires the exact "new product found" WhatsApp message the
 * sync uses (rendered draft image + caption) for one daraz_id, without
 * touching sync state. Pass { darazId } or omit to use the first catalog item.
 */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminNumbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",").map((n) => n.trim().replace(/\D/g, "")).filter(Boolean);
  if (!whatsappConfigured() || adminNumbers.length === 0) {
    return NextResponse.json({ error: "WhatsApp bridge or ADMIN_NUMBERS not configured" }, { status: 500 });
  }

  const body = await req.json().catch(() => ({}));
  const requested = body?.darazId ? String(body.darazId).replace(/\D/g, "") : null;

  try {
    const catalog = await fetchAllDarazProducts();
    const darazId = requested ?? catalog.ids[0];
    const detail = catalog.products[darazId];
    if (!detail) {
      return NextResponse.json({ error: `daraz_id ${darazId} not found in catalog` }, { status: 404 });
    }

    // Same registration the sync does so the draft exists for the image render.
    await recordPendingDarazIds([darazId], catalog.products);

    const results = await renderAndSendNewProductAsk(darazId, detail, adminNumbers);
    return NextResponse.json({ darazId, name: detail.name_en, sent_to: adminNumbers, results });
  } catch (err) {
    console.error("[Daraz Test Notify] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Test notify failed" },
      { status: 502 }
    );
  }
}
