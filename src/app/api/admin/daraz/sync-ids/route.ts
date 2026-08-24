// Allow up to 5 min on Vercel (Pro plan) — catalog walk + batched AI rewrite
// + per-product PNG render/upload are all slow.
export const maxDuration = 300;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchAllDarazProducts } from "@/lib/daraz";
import {
  getAllKnownDarazIds,
  getKnownDarazIds,
  markDarazDecision,
  notifyPendingProducts,
  recordMessage,
  recordPendingDarazIds,
  sendWhatsApp,
  whatsappConfigured,
} from "@/lib/daraz-sync";

/**
 * Daraz sync (button lives on /admin/products), rigid linear phases:
 * 1. FLUSH  — items still 'pending' from earlier runs (= their ask never
 *             went out) are retried FIRST.
 * 2. SCAN   — brand-new catalog ids are registered 'pending' and queued too.
 * 3. NOTIFY — one batched AI rewrite, then per-item WhatsApp ask; each item
 *             is isolated, failures stay 'pending' for the next sync.
 * 4. REMOVAL— known ids that vanished from Daraz → 'missing' + yes/no ask
 *             on removing them from the website.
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

    // Phase 1+2: build the notify queue.
    const allKnown = await getAllKnownDarazIds();
    const flushIds = [...allKnown.entries()].filter(([, status]) => status === "pending").map(([id]) => id);

    const known = await getKnownDarazIds(catalog.ids);
    const newIds = catalog.ids.filter((id) => !known.has(id));
    await recordPendingDarazIds(newIds, catalog.products);

    // Phase 3: notify everything outstanding (flush first, then new).
    const canNotify = adminNumbers.length > 0 && whatsappConfigured();
    let notified = { sent: [] as string[], failed: [] as Array<{ darazId: string; error: string }> };
    const catalogSet = new Set(catalog.ids);
    const missingIds = [...allKnown.entries()]
      .filter(([id, status]) => status !== "missing" && !catalogSet.has(id))
      .map(([id]) => id);
    const notifyIds = [...flushIds, ...newIds].filter((id) => !missingIds.includes(id));
    if (canNotify && notifyIds.length > 0) {
      notified = await notifyPendingProducts(notifyIds, catalog.products, adminNumbers);
    }

    // Phase 4: removal asks.
    const removalsAsked: string[] = [];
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
      flushed_ids: flushIds,
      notify_sent: notified.sent,
      notify_failed: notified.failed,
      missing_ids: missingIds,
      removals_asked_count: removalsAsked.length,
      already_known: known.size,
      whatsapp_skipped: !canNotify,
    });
  } catch (err) {
    console.error("[Daraz Sync] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: err instanceof Error && err.message.includes("authorize") ? 400 : 502 }
    );
  }
}
