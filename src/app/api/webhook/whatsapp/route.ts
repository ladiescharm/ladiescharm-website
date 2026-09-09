export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  buildWebsiteDraft,
  ensureImages,
  evaluateAssistantTurn,
  getDarazProductDetail,
  getReplyChain,
  listProductOnSite,
  markDarazDecision,
  recordInboundMessage,
  recordMessage,
  removeProductFromSite,
  resolveThreadDarazId,
  saveDarazDraft,
  sendWhatsApp,
  sendWhatsAppImage,
} from "@/lib/daraz-sync";
import { renderProductPreviewImage } from "@/lib/product-preview-image";

/**
 * Inbound WhatsApp webhook for the Daraz listing assistant.
 *
 * Configure the bridge (whatsapp-api-onqu.onrender.com) to POST received
 * messages here. If WHATSAPP_WEBHOOK_SECRET is set, requests must include
 * it as ?secret=… or an x-webhook-secret header.
 *
 * Flow: the admin's WhatsApp quote-reply (replied_to_id → daraz_messages)
 * resolves which daraz product they mean — quoting is the ONLY thread
 * mechanism. The AI then receives just that quote-chain as context, decides
 * the next question or produces final product JSON, and either lists the
 * product on the website or replies with the next question. Loops until the
 * admin approves.
 */

const GEMINI_MODEL = process.env.GEMINI_API_MODEL;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

// Tolerant parse — matches the real bridge payload:
function parseInbound(root: Record<string, unknown>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pick = (...paths: Array<(b: any) => unknown>) => {
    for (const p of paths) {
      const v = p(root);
      if (v != null && typeof v !== "object") return String(v);
    }
    return null;
  };
  return {
    event: pick((b) => b.event),
    messageId: pick(
      (b) => b.payload?.id, (b) => b.message_id, (b) => b.id,
      (b) => b.key?.id, (b) => b.results?.message_id
    ),
    phone: pick(
      (b) => b.payload?.from, (b) => b.payload?.chat_id,
      (b) => b.from, (b) => b.sender, (b) => b.phone, (b) => b.chat_id
    ),
    text: pick(
      (b) => b.payload?.body, (b) => b.text?.body, (b) => b.text,
      (b) => b.message?.text, (b) => b.message, (b) => b.body
    ),
    quoted: pick(
      (b) => b.payload?.replied_to_id, (b) => b.context?.id,
      (b) => b.quoted_message_id, (b) => b.reply_to, (b) => b.replied_to,
      (b) => b.quoted?.id, (b) => b.replied_to_id
    ),
    isFromMe: (() => {
      const v = root.is_from_me ?? (root.payload as Record<string, unknown> | undefined)?.is_from_me;
      return v === true || v === "true";
    })(),
  };
}

export async function POST(req: NextRequest) {
  const secret = process.env.WHATSAPP_WEBHOOK_SECRET;
  if (secret && req.nextUrl.searchParams.get("secret") !== secret && req.headers.get("x-webhook-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: true, ignored: "invalid json" });
  }
  console.log("[WA Webhook] payload:", JSON.stringify(body).slice(0, 2000));

  const inbound = parseInbound(body);
  if (inbound.event && inbound.event !== "message") {
    return NextResponse.json({ ok: true, ignored: `event=${inbound.event}` });
  }
  if (inbound.isFromMe) {
    // Echo of our own outbound messages — never respond to those.
    return NextResponse.json({ ok: true, ignored: "is_from_me" });
  }
  if (!inbound.phone || !inbound.text) {
    return NextResponse.json({ ok: true, ignored: "missing phone/text" });
  }
  const phone = inbound.phone.replace(/[^0-9]/g, "").split("@")[0];

  // Only answer messages from the admin's own numbers — anyone else hitting
  // this endpoint (or the bridge relaying other chats) gets ignored.
  const adminNumbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",")
    .map((n) => n.trim().replace(/[^0-9]/g, ""))
    .filter(Boolean);
  if (!adminNumbers.includes(phone)) {
    console.log("[WA Webhook] ignored non-admin sender:", phone);
    return NextResponse.json({ ok: true, ignored: "non-admin sender" });
  }

  // 1. Store the admin's message — atomically once. Bridge retries (our
  // Gemini turns can be slow) land here and exit with a fast 200 instead of
  // triggering duplicate AI replies.
  const inserted = await recordInboundMessage({
    phone,
    body: inbound.text,
    waMessageId: inbound.messageId,
    replyToWaMessageId: inbound.quoted,
  });
  if (!inserted) {
    console.log("[WA Webhook] duplicate delivery ignored:", inbound.messageId);
    return NextResponse.json({ ok: true, ignored: "duplicate" });
  }

  // Quote-reply is the only thread mechanism: no quote → nothing to do.
  const darazId = await resolveThreadDarazId(inbound.quoted);
  if (!darazId) {
    const help = "I can only work with replies — please reply directly (swipe → reply) to one of my messages about the product.";
    await sendAndRecord(phone, help, null, inbound.messageId);
    return NextResponse.json({ ok: true, resolved: false });
  }

  // Removal threads are binary — handle without the AI.
  const admin = createAdminClient();
  const { data: trackRow } = await admin
    .from("daraz_ids")
    .select("status")
    .eq("daraz_id", Number(darazId))
    .maybeSingle<{ status: string }>();

  if (trackRow?.status === "missing") {
    const answer = inbound.text.trim().toLowerCase();
    if (/^(y|yes|haan|han|remove|delete|confirm|remove it)\b/.test(answer)) {
      try {
        await removeProductFromSite(darazId);
        await sendAndRecord(phone, "Removed from ladiescharm.com ✅", darazId, inbound.messageId);
      } catch (err) {
        console.error("[WA Webhook] Removal failed:", err);
        const reason = err instanceof Error ? err.message : "unknown";
        await sendAndRecord(phone, `Couldn't delete it (it may have orders attached). Remove it manually in /admin/products. (${reason})`, darazId, inbound.messageId);
      }
    } else if (/^(n|no|nahi|keep|stay|rehtay|rakh)/.test(answer)) {
      await markDarazDecision(darazId, "discarded");
      await sendAndRecord(phone, "Kept on the website.", darazId, inbound.messageId);
    } else {
      await sendAndRecord(phone, "Reply YES to remove it from the website, or NO to keep it.", darazId, inbound.messageId);
    }
    return NextResponse.json({ ok: true, removal_thread: true });
  }

  try {
    await runAssistantTurn(phone, darazId, inbound.text, inbound.messageId);
  } catch (err) {
    console.error("[WA Webhook] Assistant turn failed:", err);
    await sendAndRecord(phone, `Something went wrong: ${err instanceof Error ? err.message : "unknown error"}`, darazId, inbound.messageId);
  }
  return NextResponse.json({ ok: true });
}

async function sendAndRecord(
  phone: string,
  text: string,
  darazId: string | null,
  replyToWaMessageId?: string | null
) {
  const waMessageId = await sendWhatsApp(phone, text, replyToWaMessageId);
  await recordMessage({ direction: "out", phone, body: text, waMessageId, darazId, replyToWaMessageId });
}

async function runAssistantTurn(
  phone: string,
  darazId: string,
  adminText: string,
  replyToWaMessageId?: string | null
) {
  if (!GEMINI_MODEL || !GEMINI_KEY) throw new Error("Gemini env vars not configured");
  const admin = createAdminClient();

  const [detail, replyChain, categories, draftRow] = await Promise.all([
    getDarazProductDetail(darazId),
    getReplyChain(replyToWaMessageId ?? null),
    admin.from("categories").select("id, name, slug"),
    admin
      .from("daraz_ids")
      .select("draft")
      .eq("daraz_id", Number(darazId))
      .maybeSingle<{ draft: Record<string, unknown> | null }>(),
  ]);
  const isFirstTurn = !draftRow.data?.draft;
  // First turn: pre-build the complete website-shaped draft from Daraz data.
  const currentDraft = draftRow.data?.draft ?? buildWebsiteDraft(detail);

  // Only the quoted reply-chain is shown to the model — never full history.
  const transcript = replyChain
    .map((m) => `${m.direction === "in" ? "ADMIN" : "YOU"}: ${m.body}`)
    .join("\n");
  const categoryList = (categories.data ?? [])
    .map((c) => `${c.id}: ${c.name} (${c.slug})`)
    .join("\n");

  const parsed = await evaluateAssistantTurn({
    darazId,
    detail,
    isFirstTurn,
    currentDraft,
    categoryList,
    transcript,
    adminText,
  });
  if (!parsed) {
    await sendAndRecord(phone, "(no AI response)", darazId, replyToWaMessageId);
    return;
  }

  if (parsed.discard) {
    await markDarazDecision(darazId, "discarded");
    await sendAndRecord(phone, parsed.message ?? "Discarded — won't be listed.", darazId, replyToWaMessageId);
  } else if (parsed.product && typeof parsed.product === "object" && !parsed.ready_to_list) {
    // Draft revision — persist it and attach the styled preview image.
    const product = ensureImages(parsed.product as Record<string, unknown>, detail);
    await saveDarazDraft(darazId, product);
    try {
      const png = await renderProductPreviewImage({
        darazId,
        summary: detail,
        draft: product,
        categoryName:
          (categories.data ?? []).find((c) => c.id === Number(product.category_id))?.name ?? null,
      });
      const waMessageId = await sendWhatsAppImage(
        phone,
        png,
        (parsed.message ?? "Updated draft").slice(0, 500),
        replyToWaMessageId
      );
      await recordMessage({
        direction: "out",
        phone,
        body: `[HTML draft attached] ${parsed.message ?? ""}`,
        waMessageId,
        darazId,
        replyToWaMessageId,
      });
    } catch (err) {
      console.error("[WA Webhook] File send failed, falling back to text:", err);
      await sendAndRecord(phone, parsed.message ?? "(draft updated)", darazId, replyToWaMessageId);
    }
  } else if (parsed.ready_to_list && parsed.product && typeof parsed.product === "object") {
    const product = ensureImages(parsed.product as Record<string, unknown>, detail);
    await saveDarazDraft(darazId, product);
    const { id: productId, slug } = await listProductOnSite(darazId, product, detail.sku);
    const msg = `${parsed.message ?? "Listed!"}\n\nLive at: https://ladiescharm.com/product/${slug}`;
    console.log(`[WA Webhook] Listed daraz ${darazId} as product ${productId}`);
    await sendAndRecord(phone, msg.trim(), darazId, replyToWaMessageId);
  } else {
    await sendAndRecord(phone, parsed.message ?? "(no response)", darazId, replyToWaMessageId);
  }
}
