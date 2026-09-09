export const maxDuration = 60;

import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchAllDarazProducts } from "@/lib/daraz";
import {
  getAllKnownDarazIds,
  getKnownDarazIds,
  getWebAskedCard,
  markDarazAsked,
  markDarazDecision,
  notifyPendingProducts,
  pngDataUrl,
  recordMessage,
  recordPendingDarazIds,
  runWebAssistantTurn,
  sendWhatsApp,
  syncListedProductStock,
  whatsappConfigured,
} from "@/lib/daraz-sync";
import { getDarazAskChannelSetting } from "@/app/admin/actions";
import { mapWithConcurrency } from "@/lib/concurrency";
import type { DarazReviewCard } from "@/lib/types";

function sseHeaders() {
  return new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
}

const FIRST_ASK = "First ask — rewrite the listing per the copy rules and say what you need confirmed.";

// Each "ask" is an AI call + a render, not just a fetch — kept modest to
// avoid hammering the AI provider's rate limit on a catalog with many new
// finds at once. Re-surfacing (no AI call, just a saved-draft render) can
// run a bit hotter.
const ASK_CONCURRENCY = 4;
const RESURFACE_CONCURRENCY = 6;

type CardEvent = DarazReviewCard;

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
  const channel = await getDarazAskChannelSetting();

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const canNotify = adminNumbers.length > 0 && whatsappConfigured();

      // Paste the first AI ask for one product into a streamed review card.
      // Ocean of pending items is bounded by the catalog; failures stay
      // 'pending' so the next run retries them.
      const askFirst = async (
        darazId: string
      ): Promise<CardEvent> => {
        const res = await runWebAssistantTurn(darazId, FIRST_ASK);
        if (res.listed) {
          return { darazId, message: res.message, status: "listed" };
        }
        if (res.discarded) {
          return { darazId, message: res.message, status: "discarded" };
        }
        if (res.draft) {
          await markDarazAsked(darazId);
          return { darazId, message: res.message, previewPng: pngDataUrl(res.previewPng), status: "asked", product: res.product };
        }
        return { darazId, message: res.error ?? res.message, status: "error" };
      };

      try {
        if (channel === "web") {
          // ---- Web channel: results surface in the sync modal ----

          // Stage 0 — flush previously found products still awaiting their first ask.
          send({ type: "step_start", step: 0, message: "Flushing pending asks..." });
          const allKnown = await getAllKnownDarazIds();
          const flushIds = [...allKnown.entries()].filter(([, status]) => status === "pending").map(([id]) => id);
          let flushDone = 0;
          const flushedCards = await mapWithConcurrency(flushIds, ASK_CONCURRENCY, async (darazId) => {
            const card = await askFirst(darazId);
            flushDone++;
            send({
              type: "step_progress", step: 0,
              progress: flushIds.length ? Math.round((flushDone / flushIds.length) * 10) : 10,
              message: `Asked about ${darazId}`,
            });
            send({ type: "product", status: card.status, darazId: card.darazId, message: card.message ?? "", previewPng: card.previewPng ?? null, product: card.product ?? null });
            return card;
          });
          send({
            type: "step_complete", step: 0,
            message: `Flushed ${flushIds.length} pending (${flushedCards.filter((c) => c.status === "asked").length} asked, ${flushedCards.filter((c) => c.status === "error").length} failed)`,
          });

          // Stage 1 — fetch the full catalog.
          send({ type: "step_start", step: 1, message: "Fetching Daraz catalog..." });
          const catalog = await fetchAllDarazProducts("all", (p) => {
            const total = p.total ? `/${p.total}` : "";
            const pages = p.total ? Math.ceil(p.total / 50) : 0;
            send({
              type: "step_progress", step: 1,
              progress: p.total ? 10 + Math.round((p.page / pages) * 10) : 10,
              message: `Page ${p.page}${total} — ${p.fetched} products fetched`,
            });
          });
          send({ type: "step_complete", step: 1, message: `Fetched ${catalog.ids.length} products from ${catalog.pages} pages` });

          // Stage 2 — stock update onto linked products.
          send({ type: "step_start", step: 2, message: "Syncing stock..." });
          const stockResult = await syncListedProductStock(catalog, ({ phase, done, total }) => {
            const messages = {
              catalog: `Fetching Daraz catalog: page ${done}${total ? `/${total}` : ""}`,
              compare: `Comparing stock: ${done}/${total}`,
              update: `Updating products: ${done}/${total}`,
            };
            const progress =
              phase === "catalog"
                ? Math.round(20 + (total ? (done / total) * 5 : 0))
                : phase === "compare"
                  ? Math.round(25 + (total ? (done / total) * 50 : 50))
                  : total
                    ? Math.round(75 + (done / total) * 5)
                    : 80;
            send({ type: "step_progress", step: 2, progress, message: messages[phase] });
          });
          for (const u of stockResult.updated) {
            // Keep an audit trail in the web channel history.
            await recordMessage({
              direction: "out", channel: "web", phone: "web",
              body: `📦 Stock changed (Daraz → website): ${u.name ?? `Product #${u.productId}`} ${u.from} → ${u.to}`,
              darazId: u.darazId,
              waMessageId: null,
            });
            send({ type: "stock_change", darazId: u.darazId, name: u.name ?? null, from: u.from, to: u.to });
          }
          send({
            type: "step_complete", step: 2,
            message: `Stock: ${stockResult.updated.length} changed, ${stockResult.not_in_catalog.length} not in catalog`,
          });

          // Stage 3 — filter new items, then first-ask each of them.
          send({ type: "step_start", step: 3, message: "Filtering new products..." });
          const known = await getKnownDarazIds(catalog.ids);
          const newIds = catalog.ids.filter((id) => !known.has(id));
          await recordPendingDarazIds(newIds, catalog.products);
          send({ type: "step_progress", step: 3, message: `New products: ${newIds.length} — asking...` });
          let newDone = 0;
          const newCards = await mapWithConcurrency(newIds, ASK_CONCURRENCY, async (darazId) => {
            const card = await askFirst(darazId);
            newDone++;
            send({
              type: "step_progress", step: 3,
              progress: newIds.length ? Math.round(80 + (newDone / newIds.length) * 12) : 80,
              message: `Asked about ${darazId}`,
            });
            send({ type: "product", status: card.status, darazId: card.darazId, message: card.message ?? "", previewPng: card.previewPng ?? null, product: card.product ?? null });
            return card;
          });
          send({
            type: "step_complete", step: 3,
            message: `Found ${newIds.length} new products (${newCards.filter((c) => c.status === "asked").length} asked)`,
          });

          // Stage 4 — removals surface in the modal for remove/keep.
          send({ type: "step_start", step: 4, message: "Checking for removals..." });
          const catalogSet = new Set(catalog.ids);
          const missingCards: Array<{ darazId: string; status: string }> = [];
          for (const [darazId, status] of allKnown.entries()) {
            if (status === "missing" || catalogSet.has(darazId)) continue;
            await markDarazDecision(darazId, "missing");
            missingCards.push({ darazId, status: "missing" });
            send({ type: "removal", darazId, listed: status === "listed" });
          }
          send({
            type: "step_complete", step: 4,
            message: `${missingCards.length} removed from Daraz catalog`,
          });

          // Stage 5 — re-surface previously asked products still awaiting a decision.
          const reAsked = [...allKnown.entries()].filter(([, status]) => status === "asked").map(([id]) => id);
          send({ type: "step_start", step: 5, message: "Re-surfacing asked products..." });
          let reAskedDone = 0;
          const reAskedResults = await mapWithConcurrency(reAsked, RESURFACE_CONCURRENCY, async (darazId) => {
            const existing = await getWebAskedCard(darazId);
            reAskedDone++;
            send({
              type: "step_progress", step: 5,
              progress: reAsked.length ? Math.round(92 + (reAskedDone / reAsked.length) * 8) : 92,
              message: `Re-surfacing ${darazId}...`,
            });
            if (!existing) return null;
            const card: CardEvent = { darazId, message: existing.message, previewPng: pngDataUrl(existing.previewPng), status: "asked", product: existing.product };
            send({ type: "product", status: card.status, darazId: card.darazId, message: card.message ?? "", previewPng: card.previewPng ?? null, product: card.product ?? null });
            return card;
          });
          const reAskedCards = reAskedResults.filter((c): c is CardEvent => c != null);
          send({ type: "step_complete", step: 5, message: `Re-surfaced ${reAskedCards.length}/${reAsked.length} asked products` });

          send({
            type: "done",
            data: {
              channel: "web",
              total_ids: catalog.ids.length,
              pages: catalog.pages,
              new_ids: newIds,
              flushed_ids: flushIds,
              resurfaced_asked: reAskedCards.length,
              stock_updated: stockResult.updated.length,
              unknown_stock: stockResult.not_in_catalog.length,
              missing_ids: missingCards.map((c) => c.darazId),
              cards: [...flushedCards, ...newCards, ...reAskedCards],
            },
          });
        } else {
          // ---- WhatsApp channel — unchanged byte-for-byte ----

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

          // Step 1: Sync stock onto linked products (reuses the catalog fetched above — NO second fetch).
          send({ type: "step_start", step: 1, message: "Syncing stock..." });
          const stockResult = await syncListedProductStock(catalog, ({ phase, done, total }) => {
            const messages = {
              catalog: `Fetching Daraz catalog: page ${done}${total ? `/${total}` : ""}`,
              compare: `Comparing stock: ${done}/${total}`,
              update: `Updating products: ${done}/${total}`,
            };
            const progress =
              phase === "catalog"
                ? Math.round(2 + (total ? (done / total) * 8 : 0))
                : phase === "compare"
                  ? Math.round(10 + (total ? (done / total) * 80 : 80))
                  : total
                    ? Math.round(90 + (done / total) * 10)
                    : 100;
            send({ type: "step_progress", step: 1, progress, message: messages[phase] });
          });
          // Notify admins of any stock changes on linked products.
          const stockNotified: string[] = [];
          for (const u of stockResult.updated) {
            if (!canNotify) continue;
            const body = [
              "📦 Stock changed (Daraz → website):",
              "",
              `${u.name ?? `Product #${u.productId}`}`,
              `daraz_id: ${u.darazId}`,
              `Stock: ${u.from} → ${u.to}`,
              "",
              "Updated automatically.",
            ].join("\n");
            for (const number of adminNumbers) {
              try {
                const waMessageId = await sendWhatsApp(number, body);
                await recordMessage({ direction: "out", phone: number, body, waMessageId, darazId: u.darazId });
              } catch (err) {
                console.error(`[Daraz Sync] stock notify failed for ${u.darazId} → ${number}:`, err instanceof Error ? err.message : err);
              }
            }
            stockNotified.push(u.darazId);
          }
          send({
            type: "step_complete", step: 1,
            message: `Stock: ${stockResult.updated.length} changed, ${stockResult.not_in_catalog.length} not in catalog`,
          });

          // Step 2: Compare IDs
          send({ type: "step_start", step: 2, message: "Comparing IDs..." });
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
            type: "step_complete", step: 2,
            message: `${known.size} known, ${newIds.length} new, ${missingIds.length} missing`,
          });

          // Step 3: AI Rewrite
          send({ type: "step_start", step: 3, message: "AI rewriting new products..." });
          const notifyIds = [...flushIds, ...newIds].filter((id) => !missingIds.includes(id));
          // notifyPendingProducts handles the AI rewrite internally
          let notified = { sent: [] as string[], failed: [] as Array<{ darazId: string; error: string }> };
          if (canNotify && notifyIds.length > 0) {
            send({ type: "step_progress", step: 3, progress: 50, message: `Rewriting ${notifyIds.length} products...` });
            notified = await notifyPendingProducts(notifyIds, catalog.products, adminNumbers);
          }
          send({
            type: "step_complete", step: 3,
            message: `Rewrote and processed ${notified.sent.length} products, ${notified.failed.length} failed`,
          });

          // Step 4: Notify (removal asks)
          send({ type: "step_start", step: 4, message: "Sending removal notifications..." });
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
            type: "step_complete", step: 4,
            message: `Sent ${removalsAsked.length} removal notifications`,
          });

          send({
            type: "done",
            data: {
              channel: "whatsapp",
              total_ids: catalog.ids.length,
              pages: catalog.pages,
              new_ids: newIds,
              flushed_ids: flushIds,
              stock_updated: stockResult.updated.length,
              stock_notified: stockNotified.length,
              notify_sent: notified.sent,
              notify_failed: notified.failed,
              missing_ids: missingIds,
              removals_asked_count: removalsAsked.length,
              already_known: known.size,
              whatsapp_skipped: !canNotify,
            },
          });
        }
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Daraz sync failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}