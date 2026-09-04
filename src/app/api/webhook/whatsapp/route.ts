export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import slugify from "slugify";
import { generateSkuFromTitle } from "@/lib/sku";
import {
  buildWebsiteDraft,
  getDarazProductDetail,
  getReplyChain,
  markDarazDecision,
  recordInboundMessage,
  recordMessage,
  removeProductFromSite,
  resolveThreadDarazId,
  saveDarazDraft,
  sendWhatsApp,
  sendWhatsAppImage,
} from "@/lib/daraz-sync";
import { DESCRIPTION_RULES, HIGHLIGHTS_RULES, TAGS_RULES } from "@/lib/ai/listing-rules";
import {
  writeProductOptionsAndVariants,
  type DraftOption,
  type DraftVariant,
} from "@/lib/product-variants";
import { renderProductPreviewImage } from "@/lib/product-preview-image";
import type { DarazProductSummary } from "@/lib/daraz";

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
// { device_id, event: "message", payload: { id, chat_id/from, body,
//   quoted_body, replied_to_id, is_from_me, timestamp }, session_id }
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

/**
 * The AI sometimes drops or empties images in its product JSON — never let a
 * saved draft or listing lose them. Normalizes to the website-shaped
 * product_images array, falling back through flat images → fresh Daraz URLs.
 */
function ensureImages(
  product: Record<string, unknown>,
  detail: DarazProductSummary
): Record<string, unknown> {
  const fromProductImages = Array.isArray(product.product_images)
    ? (product.product_images as Array<{ image_url?: unknown }>)
        .map((i) => String(i?.image_url ?? ""))
        .filter((u) => /^https?:\/\//i.test(u))
    : [];
  const fromFlat = Array.isArray(product.images)
    ? (product.images as unknown[]).map(String).filter((u) => /^https?:\/\//i.test(u))
    : [];
  const urls = fromProductImages.length > 0 ? fromProductImages : fromFlat.length > 0 ? fromFlat : detail.images;
  const out = { ...product, product_images: urls.map((image_url, i) => ({ image_url, sort_order: i })) };
  delete (out as Record<string, unknown>).images;
  return out;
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

  const systemPrompt = `You are the listing assistant for ladiescharm.com (a Pakistani jewelry/beads/crafts store).
A new product was found on the seller's Daraz store. Your job: agree on a website version of it with the admin over WhatsApp, then list it.

DARAZ PRODUCT DATA (source of truth on the first turn):
${JSON.stringify(detail)}

CURRENT DRAFT — the complete website-shaped listing (on the first turn it is pre-filled straight from DARAZ PRODUCT DATA; copy fields are still null):
${JSON.stringify(currentDraft)}

WEBSITE CATEGORIES (category_id MUST be one of these ids — the Daraz category id is NOT valid on the website; pick the closest match or null):
${categoryList}

DRAFT SHAPE: name, product_description, highlights, tags[], category_id, price, special_price, stock, sku, weight/length/width/height, weight_unit, dimension_unit, dimensions_at_variant_level, product_images[{image_url,sort_order}], product_options[{name,has_images,product_option_values[{value}]}], product_variants[{price,special_price,weight,length,width,height,stock,sku,variant_options[{name,value}],variant_images[{image_url,sort_order}]}]

TURN RULES:
- FIRST TURN (${isFirstTurn ? "this IS the first turn" : "not the first turn"}): fill ONLY product_description, highlights, tags, category_id per COPY RULES below. Everything else (name, prices, stock, skus, images, variants with their weights/dimensions) is already correct — pass it through UNCHANGED.
- LATER TURNS: the admin owns the draft. Apply EXACTLY every change they request to ANY field — title, price, stock, sku, variant prices/stock/skus, images, category, tags, highlights, description. Fields they did not mention keep their CURRENT DRAFT values. If they ask to add/remove/rename a variant, edit product_variants and product_options accordingly.
- ALWAYS return the COMPLETE updated draft object in "product" — never a partial diff.

COPY RULES — used ONLY on the first turn for description/highlights/tags/category:
${DESCRIPTION_RULES}
${HIGHLIGHTS_RULES}
${TAGS_RULES}
- category_id: MUST be a WEBSITE CATEGORIES id above, never the Daraz category id. Plain ASCII output everywhere.

CONVERSATION SO FAR:
${transcript || "(you just sent the first ask)"}
NEWEST ADMIN MESSAGE: ${adminText}

RULES:
- Reply with STRICT JSON only: {"message": "<whatsapp text to send>", "product": <object|null>, "ready_to_list": <bool>, "discard": <bool>}
- The admin may say "discard"/"don't list": then set discard=true, ready_to_list=false, product=null, and confirm in "message".
- MESSAGE LENGTH — NEVER paste the product listing (name/price/description/highlights) into "message"; the app attaches the full draft as a PNG IMAGE automatically:
  - Admin requested changes: apply them to the draft, set ready_to_list=false. "message" = 1-2 lines: what changed + "Anything else to change?".
  - Admin asks to see the draft ("what did you write", "show me"): return the unchanged draft in "product" with ready_to_list=false; "message" like "Attached the current draft."
  - Admin clearly approves ("yes list it", "looks good", "done"): set ready_to_list=true with the FINAL draft in "product". "message" is ONLY a short confirmation such as "Listed ✅" — no product details.`;

  const aiRaw = await generateGemini(systemPrompt);
  console.log(`[WA Webhook] AI raw response: ${aiRaw.slice(0, 1000)}`);

  let parsed: {
    message?: string;
    product?: Record<string, unknown> | null;
    ready_to_list?: boolean;
    discard?: boolean;
  };
  try {
    parsed = JSON.parse(aiRaw.replace(/^```json?\n?|```$/g, "").trim());
  } catch {
    parsed = { message: aiRaw.slice(0, 1000), product: null, ready_to_list: false, discard: false };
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

async function listProductOnSite(
  darazId: string,
  draft: Record<string, unknown>,
  darazSku?: string | null
): Promise<{ id: number; slug: string }> {
  const admin = createAdminClient();
  const name = String(draft.name ?? "").trim() || `Daraz item ${darazId}`;
  const slug = `${slugify(name, { lower: true, strict: true }).slice(0, 80)}-${darazId}`;
  const num = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const sku = String(draft.sku ?? darazSku ?? "").trim() || generateSkuFromTitle(name);

  // daraz_id has no unique constraint, so look up manually: update or insert.
  // Only website-schema fields are accepted — anything else in the draft is
  // ignored by construction.
  const row = {
    daraz_id: Number(darazId),
    name,
    slug,
    product_description: (draft.product_description as string) ?? null,
    highlights: (draft.highlights as string) ?? null,
    // Multi-variant drafts carry null here — numbers live on the variants.
    price: num(draft.price),
    special_price: num(draft.special_price),
    weight: num(draft.weight),
    length: num(draft.length),
    width: num(draft.width),
    height: num(draft.height),
    stock: num(draft.stock) ?? 0,
    sku,
    weight_unit: (draft.weight_unit as string) ?? "kg",
    dimension_unit: (draft.dimension_unit as string) ?? "cm",
    dimensions_at_variant_level: draft.dimensions_at_variant_level === true,
    tags: Array.isArray(draft.tags) ? (draft.tags as string[]) : null,
    category_id: num(draft.category_id),
    is_new: true,
    hidden: false,
  };
  const { data: existing } = await admin
    .from("products")
    .select("id")
    .eq("daraz_id", Number(darazId))
    .maybeSingle<{ id: number }>();

  let productId: number;
  if (existing) {
    const { error } = await admin.from("products").update(row).eq("id", existing.id);
    if (error) throw new Error(`Product update failed: ${error.message}`);
    productId = existing.id;
  } else {
    const { data: inserted, error } = await admin.from("products").insert(row).select("id").single<{ id: number }>();
    if (error) throw new Error(`Product insert failed: ${error.message}`);
    productId = inserted.id;
  }

  // Images: website-shaped product_images, falling back to flat images.
  const images = Array.isArray(draft.product_images)
    ? (draft.product_images as Array<{ image_url?: unknown }>)
        .map((i) => String(i?.image_url ?? ""))
        .filter(Boolean)
    : Array.isArray(draft.images)
      ? (draft.images as unknown[]).map(String).filter(Boolean)
      : [];
  await admin.from("product_images").delete().eq("product_id", productId);
  if (images.length > 0) {
    await admin
      .from("product_images")
      .insert(images.map((image_url, i) => ({ product_id: productId, image_url, sort_order: i })));
  }

  // Options + variants: wipe children and rebuild from the draft (shared
  // writer also used by the admin "Import from Daraz" tool).
  const options = Array.isArray(draft.product_options)
    ? (draft.product_options as DraftOption[])
    : [];
  const variants = Array.isArray(draft.product_variants)
    ? (draft.product_variants as DraftVariant[])
    : [];
  await writeProductOptionsAndVariants(admin, productId, options, variants, name);

  await markDarazDecision(darazId, "listed", productId);
  return { id: productId, slug };
}

async function generateGemini(systemPrompt: string): Promise<string> {  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: "Continue the conversation per the rules." }] }],
        generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(60_000),
    }
  );
  if (!res.ok) throw new Error(`Gemini failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  return json.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}
