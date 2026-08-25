export const maxDuration = 60;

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

function sseHeaders() {
  return new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
}

export async function POST() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const adminNumbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",").map((n) => n.trim().replace(/\D/g, "")).filter(Boolean);

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        // Step 1: Fetch catalog with page-by-page progress
        send({ type: "step_start", step: 0, message: "Fetching Daraz catalog..." });
        const catalog = await fetchAllDarazProducts("all", (p) => {
          const total = p.total ? `/${p.total}` : "";
          send({
            type: "step_progress", step: 0,
            progress: p.total ? Math.round((p.page / Math.ceil(p.total / 50)) * 100) : undefined,
            message: `Page ${p.page}${total} — ${p.fetched} products fetched`,
          });
        });
        send({ type: "step_complete", step: 0, message: `Fetched ${catalog.ids.length} products from ${catalog.pages} pages` });

        // Step 2: Compare IDs
        send({ type: "step_start", step: 1, message: "Comparing IDs..." });
        const allKnown = await getAllKnownDarazIds();
        const flushIds = [...allKnown.entries()].filter(([, status]) => status === "pending").map(([id]) => id);
        const known = await getKnownDarazIds(catalog.ids);
        const newIds = catalog.ids.filter((id) => !known.has(id));
        await recordPendingDarazIds(newIds, catalog.products);
        const catalogSet = new Set(catalog.ids);
        const missingIds = [...allKnown.entries()]
          .filter(([id, status]) => status !== "missing" && !catalogSet.has(id))
          .map(([id]) => id);
        send({
          type: "step_complete", step: 1,
          message: `${known.size} known, ${newIds.length} new, ${missingIds.length} missing`,
        });

        // Step 3: AI Rewrite
        send({ type: "step_start", step: 2, message: "AI rewriting new products..." });
        const canNotify = adminNumbers.length > 0 && whatsappConfigured();
        const notifyIds = [...flushIds, ...newIds].filter((id) => !missingIds.includes(id));
        // notifyPendingProducts handles the AI rewrite internally
        let notified = { sent: [] as string[], failed: [] as Array<{ darazId: string; error: string }> };
        if (canNotify && notifyIds.length > 0) {
          send({ type: "step_progress", step: 2, progress: 50, message: `Rewriting ${notifyIds.length} products...` });
          notified = await notifyPendingProducts(notifyIds, catalog.products, adminNumbers);
        }
        send({
          type: "step_complete", step: 2,
          message: `Rewrote and processed ${notified.sent.length} products, ${notified.failed.length} failed`,
        });

        // Step 4: Notify (removal asks)
        send({ type: "step_start", step: 3, message: "Sending removal notifications..." });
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
        send({
          type: "step_complete", step: 3,
          message: `Sent ${removalsAsked.length} removal notifications`,
        });

        send({
          type: "done",
          data: {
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
          },
        });
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Daraz sync failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
