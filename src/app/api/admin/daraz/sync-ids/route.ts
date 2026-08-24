// Allow up to 5 min on Vercel (Pro plan) — catalog walks + AI turns are slow.
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchAllDarazProducts } from "@/lib/daraz";
import {
  getAllKnownDarazIds,
  getKnownDarazIds,
  markDarazDecision,
  recordMessage,
  recordPendingDarazIds,
  renderAndSendNewProductAsk,
  rewriteDarazDescriptions,
  sendWhatsApp,
  whatsappConfigured,
} from "@/lib/daraz-sync";

/**
 * Daraz sync (button lives on /admin/products), two directions:
 * - NEW daraz products → register 'pending' + WhatsApp the draft preview
 *   HTML file asking whether to list.
 * - KNOWN ids that vanished from Daraz → mark 'missing' + WhatsApp yes/no
 *   on removing them from the website ("yes" deletes product + tracking row).
 */
export async function POST() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminNumbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",").map((n) => n.trim().replace(/\D/g, "")).filter(Boolean);

  try {
    const catalog = await fetchAllDarazProducts();
    const known = await getKnownDarazIds(catalog.ids);
    const newIds = catalog.ids.filter((id) => !known.has(id));
    await recordPendingDarazIds(newIds, catalog.products);

    const allKnown = await getAllKnownDarazIds();
    const catalogSet = new Set(catalog.ids);
    const missingIds = [...allKnown.entries()]
      .filter(([id, status]) => status !== "missing" && !catalogSet.has(id))
      .map(([id]) => id);

    const notified: Array<{ darazId: string; name: string | null }> = [];
    const removalsAsked: string[] = [];

    const canNotify = adminNumbers.length > 0 && whatsappConfigured();

    // Rewrite every new product's description in one batched AI call before
    // any ask goes out — the WhatsApp images show rewritten copy, not raw
    // Daraz text.
    const rewrites = canNotify && newIds.length > 0
      ? await rewriteDarazDescriptions(catalog.products, newIds)
      : new Map<string, { product_description: string; highlights: string }>();

    for (const darazId of newIds) {
      const detail = catalog.products[darazId];
      if (!detail) continue;

      if (canNotify) {
        await renderAndSendNewProductAsk(darazId, detail, adminNumbers, rewrites.get(darazId) ?? null);
      }
      notified.push({ darazId, name: detail.name_en });
    }

    for (const darazId of missingIds) {
      await markDarazDecision(darazId, "missing");
      if (!canNotify) continue;
      const body = [
        "⚠️ Product removed from Daraz!",
        "",
        `daraz_id: ${darazId}`,
        allKnown.get(darazId) === "listed"
          ? "It is currently LIVE on ladiescharm.com."
          : "It was never listed on the website.",
        "",
        "Reply YES to remove it from the website, or NO to keep it.",
      ].join("\n");
      for (const number of adminNumbers) {
        try {
          const waMessageId = await sendWhatsApp(number, body);
          await recordMessage({ direction: "out", phone: number, body, waMessageId, darazId });
        } catch (err) {
          console.error(`[Daraz Sync] removal ask failed for ${darazId} → ${number}:`, err instanceof Error ? err.message : err);
        }
      }
      removalsAsked.push(darazId);
    }

    return NextResponse.json({
      total_ids: catalog.ids.length,
      pages: catalog.pages,
      new_ids: newIds,
      missing_ids: missingIds,
      removals_asked_count: removalsAsked.length,
      already_known: known.size,
      notified_count: notified.length,
      whatsapp_skipped: !whatsappConfigured() || adminNumbers.length === 0,
    });
  } catch (err) {
    console.error("[Daraz Sync] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: err instanceof Error && err.message.includes("authorize") ? 400 : 502 }
    );
  }
}
