import { createAdminClient } from "@/utils/supabase/admin";
import {
  fetchAllDarazProducts,
  fetchDarazProduct,
  type DarazProductSummary,
  type DarazSkuSummary,
} from "@/lib/daraz";
import { DESCRIPTION_RULES, HIGHLIGHTS_RULES, TAGS_RULES } from "@/lib/ai/listing-rules";

// Shared helpers for the Daraz → WhatsApp → AI listing pipeline.

const WHATSAPP_API_URL = process.env.WHATSAPP_API_URL;
const WHATSAPP_API_USER = process.env.WHATSAPP_API_USER;
const WHATSAPP_API_PASS = process.env.WHATSAPP_API_PASS;
const WHATSAPP_DEVICE_ID = process.env.WHATSAPP_DEVICE_ID;

const detailCache = new Map<string, DarazProductSummary>();

/** Detail for one daraz item — cached; /product/item/get on miss. */
export async function getDarazProductDetail(itemId: string): Promise<DarazProductSummary> {
  const cached = detailCache.get(itemId);
  if (cached) return cached;
  const product = await fetchDarazProduct(itemId);
  detailCache.set(itemId, product);
  return product;
}

/** Ids already registered in daraz_ids (any status) — sync skips these. */
export async function getKnownDarazIds(ids: string[]): Promise<Set<string>> {
  const admin = createAdminClient();
  if (ids.length === 0) return new Set();
  const { data } = await admin
    .from("daraz_ids")
    .select("daraz_id")
    .in("daraz_id", ids.map(Number));
  return new Set((data ?? []).map((r) => String(r.daraz_id)));
}

/** Register newly discovered products as 'pending'. */
export async function recordPendingDarazIds(
  ids: string[],
  products?: Record<string, DarazProductSummary>
) {
  const admin = createAdminClient();
  if (ids.length === 0) return;
  const { error } = await admin
    .from("daraz_ids")
    .upsert(
      ids.map((id) => ({
        daraz_id: Number(id),
        status: "pending" as const,
        ...(products?.[id] ? { draft: products[id] } : {}),
      })),
      { onConflict: "daraz_id", ignoreDuplicates: true }
    );
  if (error) throw error;
}

/** Record the admin's decision or a sync finding ('missing'). */
export async function markDarazDecision(
  darazId: string,
  status: "listed" | "discarded" | "missing",
  productId?: number
) {
  const admin = createAdminClient();
  const row: Record<string, unknown> = { daraz_id: Number(darazId), status };
  if (productId != null) row.listed_product_id = productId;
  const { error } = await admin.from("daraz_ids").upsert(row, { onConflict: "daraz_id" });
  if (error) throw error;
}

/** All known ids with their status — used by sync to detect removals. */
export async function getAllKnownDarazIds(): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const { data } = await admin.from("daraz_ids").select("daraz_id, status");
  return new Map((data ?? []).map((r) => [String(r.daraz_id), r.status as string]));
}

/** Delete a product (and its images) from the website + drop the tracking row. */
export async function removeProductFromSite(darazId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("daraz_ids")
    .select("listed_product_id")
    .eq("daraz_id", Number(darazId))
    .maybeSingle<{ listed_product_id: number | null }>();

  let deleted = false;
  if (row?.listed_product_id) {
    // product_images cascade via FK.
    const { error } = await admin.from("products").delete().eq("id", row.listed_product_id);
    if (error) throw new Error(error.message);
    deleted = true;
  } else {
    const { error } = await admin.from("products").delete().eq("daraz_id", Number(darazId));
    if (!error) deleted = true;
  }
  await admin.from("daraz_ids").delete().eq("daraz_id", Number(darazId));
  console.log(`[Daraz Sync] Removed daraz ${darazId} from site (product deleted: ${deleted})`);
  return deleted;
}

/** Persist the AI's proposed listing draft so later turns build on it. */
export async function saveDarazDraft(darazId: string, product: Record<string, unknown>) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("daraz_ids")
    .upsert({ daraz_id: Number(darazId), draft: product }, { onConflict: "daraz_id" });
  if (error) throw error;
}

export function whatsappConfigured(): boolean {
  return Boolean(WHATSAPP_API_URL && WHATSAPP_API_USER && WHATSAPP_API_PASS && WHATSAPP_DEVICE_ID);
}


export async function sendWhatsApp(
  phone: string,
  body: string,
  replyToMessageId?: string | null
): Promise<string | null> {
  if (!whatsappConfigured()) throw new Error("WhatsApp bridge env vars not configured");
  const basicAuth = `Basic ${Buffer.from(`${WHATSAPP_API_USER}:${WHATSAPP_API_PASS}`).toString("base64")}`;
  // reply_message_id makes the message show as a WhatsApp quote-reply to the
  // admin's message, so inbound replies chain back to the right thread.
  const res = await fetch(WHATSAPP_API_URL!, {
    method: "POST",
    headers: {
      Authorization: basicAuth,
      "X-Device-Id": WHATSAPP_DEVICE_ID!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone: `${phone}@s.whatsapp.net`,
      message: body,
      ...(replyToMessageId ? { reply_message_id: replyToMessageId } : {}),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  console.log(`[Daraz WA] → ${phone}: ${body.slice(0, 120)}…\n[Daraz WA] ← ${res.status} ${text.slice(0, 300)}`);
  if (!res.ok) throw new Error(`WhatsApp send failed (${res.status}): ${text.slice(0, 200)}`);
  try {
    const json = JSON.parse(text);
    return json.message_id ?? json.results?.message_id ?? json.id ?? null;
  } catch {
    return null;
  }
}

export type RewrittenListing = {
  product_description: string;
  highlights: string;
  tags: string[];
  category_id: number | null;
  category_name: string | null;
};

/**
 * Rewrite descriptions + highlights AND assign website category + tags for
 * ALL newly discovered products in one batched Gemini call, before their
 * WhatsApp asks go out. Website categories are prefetched here and included
 * in the prompt (the Daraz category id is NOT valid on the website). Returns
 * a map of darazId → rewritten fields; products missing from the response
 * (or a total failure) fall back to raw Daraz data — the ask still goes out.
 */
export async function rewriteDarazDescriptions(
  products: Record<string, DarazProductSummary>,
  ids: string[]
): Promise<Map<string, RewrittenListing>> {
  const items = ids
    .map((id) => products[id])
    .filter((p): p is DarazProductSummary => Boolean(p));
  if (items.length === 0) return new Map();
  try {
    // Dynamic import: gemini.ts throws at import time when GEMINI_API_MODEL
    // is unset, and this module is imported by routes that don't need AI.
    const { generateGeminiJson } = await import("@/lib/ai/gemini");
    const admin = createAdminClient();
    const { data: cats } = await admin.from("categories").select("id, name");
    const categories = cats ?? [];
    const result = await generateGeminiJson({
      // Same copy conventions as the admin ai-batch tool — one shared source
      // of truth in listing-rules.ts.
      systemPrompt: [
        "You prepare newly discovered Daraz products for ladiescharm.com, a Pakistani jewelry/beads/crafts store.",
        "For each product: write the website description and highlights, assign the best website category, and produce search tags.",
        DESCRIPTION_RULES,
        HIGHLIGHTS_RULES,
        TAGS_RULES,
        "- category_id: MUST be one of the provided WEBSITE CATEGORY ids — never the Daraz category id. Pick the closest match, or \"\" only if nothing fits.",
        "- Keep every id exactly as given. Never invent products.",
      ].join("\n"),
      userPrompt: JSON.stringify({
        categories: categories.map((c) => ({ id: c.id, name: c.name })),
        products: items.map((p) => ({
          id: p.item_id,
          name: p.name_en,
          description: p.description_en ?? p.short_description_en ?? "",
        })),
      }),
      responseSchema: {
        type: "object",
        properties: {
          products: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                product_description: { type: "string" },
                highlights: { type: "string", description: "3-6 bullets separated by \\n" },
                tags: { type: "array", items: { type: "string" } },
                category_id: { type: "string", description: "an id from the WEBSITE CATEGORIES list, or empty string" },
              },
              required: ["id", "product_description", "highlights", "tags"],
            },
          },
        },
        required: ["products"],
      },
    });
    if (!result.ok) throw new Error(result.error);
    const parsed = result.data as {
      products?: Array<{
        id?: string;
        product_description?: string;
        highlights?: string;
        tags?: unknown;
        category_id?: string | number;
      }>;
    };
    const catNames = new Map(categories.map((c) => [Number(c.id), c.name]));
    const rewrites = new Map<string, RewrittenListing>();
    for (const p of parsed.products ?? []) {
      if (!p?.id || !p.product_description) continue;
      const categoryIdNum = Number(p.category_id);
      const category_id = Number.isFinite(categoryIdNum) && catNames.has(categoryIdNum) ? categoryIdNum : null;
      rewrites.set(String(p.id), {
        product_description: String(p.product_description),
        highlights: String(p.highlights ?? ""),
        tags: Array.isArray(p.tags) ? p.tags.map(String).filter(Boolean).slice(0, 12) : [],
        category_id,
        category_name: category_id != null ? (catNames.get(category_id) ?? null) : null,
      });
    }
    console.log(`[Daraz Sync] AI rewrote ${rewrites.size}/${items.length} new product listing(s)`);
    return rewrites;
  } catch (err) {
    console.error(
      "[Daraz Sync] Description rewrite failed, sending raw Daraz text:",
      err instanceof Error ? err.message : err
    );
    return new Map();
  }
}

/** Rows still awaiting their WhatsApp ask — 'pending' means "never notified". */
async function getPendingDarazRows(): Promise<Map<string, Record<string, unknown> | null>> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("daraz_ids").select("daraz_id, draft").eq("status", "pending");
  if (error) throw error;
  return new Map((data ?? []).map((r) => [String(r.daraz_id), (r.draft as Record<string, unknown>) ?? null]));
}

/** Ask delivered to at least one admin number — stop retrying it on future syncs. */
async function markDarazAsked(darazId: string) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("daraz_ids")
    .update({ status: "asked" })
    .eq("daraz_id", Number(darazId));
  if (error) throw error;
}

/**
 * Notify every pending product: one batched AI rewrite for all items that
 * don't have rewritten copy yet, then per item — save draft, render PNG,
 * send to each admin number, mark 'asked'. Items are isolated: any failure
* is logged and the loop continues; failed items stay 'pending' and are
 * retried by the next sync run.
 */
export async function notifyPendingProducts(
  ids: string[],
  products: Record<string, DarazProductSummary>,
  adminNumbers: string[]
): Promise<{ sent: string[]; failed: Array<{ darazId: string; error: string }> }> {
  const sent: string[] = [];
  const failed: Array<{ darazId: string; error: string }> = [];
  if (ids.length === 0 || adminNumbers.length === 0) return { sent, failed };

  const rows = await getPendingDarazRows();
  // Rewrite only items whose stored draft has no AI copy yet (raw summaries
  // carry description_en; rewritten drafts carry product_description).
  const needRewrite = ids.filter((id) => {
    const draft = rows.get(id);
    return !draft || !("product_description" in draft);
  });
  const rewrites = await rewriteDarazDescriptions(products, needRewrite);

  for (const darazId of ids) {
    const detail = products[darazId];
    try {
      if (!detail) throw new Error("not found in Daraz catalog");
      const rewrite = rewrites.get(darazId);
      const results = await renderAndSendNewProductAsk(
        darazId,
        detail,
        adminNumbers,
        rewrite ?? rows.get(darazId) ?? null
      );
      if (!results.some((r) => r.ok)) throw new Error(results[0]?.error ?? "all sends failed");
      await markDarazAsked(darazId);
      sent.push(darazId);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[Daraz Sync] ask failed for ${darazId} (will retry next sync):`, error);
      failed.push({ darazId, error });
    }
  }
  return { sent, failed };
}

/**
 * Map a Daraz summary onto the ladiescharm.com draft shape (products +
 * product_images + product_options + product_variants). Copy fields
 * (product_description/highlights/tags/category_id) start null — the AI
 * rewrite fills them. Variant-carrying products keep money/stock/dimensions
 * at variant level; the product row mirrors a lone variant so storefront
 * queries still have numbers.
 */
export function buildWebsiteDraft(detail: DarazProductSummary): Record<string, unknown> {
  const combos = detail.skus.map((s) => ({
    // Combined option value, e.g. "5 - 7 Items,Jewelry,Multicolor".
    combo: Object.values(s.options).filter(Boolean).join(",") || s.seller_sku || "",
    s,
  }));
  const single = combos.length === 1 ? combos[0].s : null;
  const hasVariants = combos.length > 1;

  // Package rule (mirrors /admin/products/new): dims sit on the product row
  // unless variants genuinely differ — identical packages across all SKUs
  // (or a lone SKU) are product-level, anything else is per-variant.
  const pkgKey = (s: DarazSkuSummary) =>
    `${s.weight ?? ""}|${s.length ?? ""}|${s.width ?? ""}|${s.height ?? ""}`;
  const samePackage = detail.skus.length > 0 && new Set(detail.skus.map(pkgKey)).size === 1;
  const dimsSource = single ?? (samePackage ? detail.skus[0] : null);

  return {
    daraz_id: Number(detail.item_id),
    name: detail.name_en,
    product_description: null,
    highlights: null,
    tags: [],
    category_id: null,
    price: single ? single.price : hasVariants ? null : detail.price,
    special_price: single ? single.special_price : hasVariants ? null : detail.special_price,
    stock: single ? single.stock : hasVariants ? 0 : detail.stock,
    sku: single ? single.seller_sku : hasVariants ? null : detail.sku,
    weight: dimsSource?.weight ?? null,
    length: dimsSource?.length ?? null,
    width: dimsSource?.width ?? null,
    height: dimsSource?.height ?? null,
    weight_unit: "kg",
    dimension_unit: "cm",
    dimensions_at_variant_level: hasVariants && !samePackage,
    is_featured: false,
    hidden: false,
    product_images: detail.images.map((image_url, i) => ({ image_url, sort_order: i })),
    ...(hasVariants
      ? {
          product_options: [
            {
              name: "Variant",
              has_images: detail.skus.some((s) => s.images.length > 0),
              product_option_values: Array.from(new Set(combos.map((c) => c.combo)))
                .filter(Boolean)
                .map((value) => ({ value })),
            },
          ],
          product_variants: combos.map(({ combo, s }) => ({
            price: s.price,
            special_price: s.special_price,
            weight: s.weight,
            length: s.length,
            width: s.width,
            height: s.height,
            stock: s.stock,
            sku: s.seller_sku,
            variant_options: combo ? [{ name: "Variant", value: combo }] : [],
            variant_images: s.images.map((image_url, sort_order) => ({ image_url, sort_order })),
          })),
        }
      : {}),
  };
}

/** Caption text shared by the real sync ask and the playground test ask. */
export function newProductAskCaption(darazId: string, detail: DarazProductSummary): string {
  return [
    "🆕 New Daraz product found!",
    `${detail.name_en ?? `(daraz_id ${darazId})`} — Rs. ${detail.special_price ?? detail.price ?? "?"}`,
    "",
    'Full details in the attached image. Reply to this message with changes to make — or say "list it" or "discard".',
  ].join("\n");
}

/**
 * The canonical "new product found" ask: renders the catalog summary as the
 * draft image and sends it to every admin number, recording each message.
 * Used by sync-ids and the playground test — one code path for both.
 * When `draftOverride` carries an AI-rewritten draft it wins for rendering
 * and is persisted so the later conversation starts from it.
 */
export async function renderAndSendNewProductAsk(
  darazId: string,
  detail: DarazProductSummary,
  adminNumbers: string[],
  draftOverride?: Record<string, unknown> | null
): Promise<Array<{ phone: string; ok: boolean; error?: string }>> {
  const { renderProductPreviewImage } = await import("@/lib/product-preview-image");
  // Base draft in the website shape; an AI-rewritten draft (or stored draft)
  // overlays its fields on top.
  const draft = buildWebsiteDraft(detail);
  if (draftOverride) Object.assign(draft, draftOverride);
  if (draftOverride) await saveDarazDraft(darazId, draft);
  const png = await renderProductPreviewImage({ darazId, summary: detail, draft });
  const caption = newProductAskCaption(darazId, detail);

  const results: Array<{ phone: string; ok: boolean; error?: string }> = [];
  for (const number of adminNumbers) {
    try {
      const waMessageId = await sendWhatsAppImage(number, png, caption);
      await recordMessage({
        direction: "out",
        phone: number,
        body: `[Image attached] ${caption}`,
        waMessageId,
        darazId,
      });
      results.push({ phone: number, ok: true });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[Daraz Sync] WhatsApp send failed for ${darazId} → ${number}:`, error);
      results.push({ phone: number, ok: false, error });
    }
  }
  return results;
}

/** Send a PNG image via the bridge's /send/image endpoint. */
export async function sendWhatsAppImage(
  phone: string,
  image: Buffer,
  caption?: string,
  replyToMessageId?: string | null
): Promise<string | null> {
  if (!whatsappConfigured()) throw new Error("WhatsApp bridge env vars not configured");
  const basicAuth = `Basic ${Buffer.from(`${WHATSAPP_API_USER}:${WHATSAPP_API_PASS}`).toString("base64")}`;
  const form = new FormData();
  form.append("phone", `${phone}@s.whatsapp.net`);
  form.append("image", new Blob([new Uint8Array(image)], { type: "image/png" }), "daraz-draft.png");
  if (caption) form.append("caption", caption);
  if (replyToMessageId) form.append("reply_message_id", replyToMessageId);
  form.append("view_once", "false");
  form.append("compress", "true");
  form.append("hd", "false");
  form.append("is_forwarded", "false");

  const res = await fetch(new URL(WHATSAPP_API_URL!).origin + "/send/image", {
    method: "POST",
    headers: {
      Authorization: basicAuth,
      "X-Device-Id": WHATSAPP_DEVICE_ID!,
    },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  console.log(`[Daraz WA] image → ${phone}\n[Daraz WA] ← ${res.status} ${text.slice(0, 300)}`);
  if (!res.ok) throw new Error(`WhatsApp image send failed (${res.status}): ${text.slice(0, 200)}`);
  try {
    const json = JSON.parse(text);
    return json.message_id ?? json.results?.message_id ?? json.id ?? null;
  } catch {
    return null;
  }
}

export async function recordMessage(m: {
  direction: "in" | "out";
  phone: string;
  body: string;
  waMessageId?: string | null;
  replyToWaMessageId?: string | null;
  darazId?: string | number | null;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("daraz_messages").upsert(
    {
      wa_message_id: m.waMessageId ?? null,
      direction: m.direction,
      phone: m.phone,
      body: m.body,
      reply_to_wa_message_id: m.replyToWaMessageId ?? null,
      daraz_id: m.darazId != null ? Number(m.darazId) : null,
    },
    { onConflict: "wa_message_id", ignoreDuplicates: true }
  );
  if (error) console.error("[Daraz WA] Failed to record message:", error.message);
}

/**
 * Records an inbound admin message exactly once. Returns false when a row
 * with the same wa_message_id already exists — the unique constraint acts
 * as an atomic guard against bridge webhook retries delivering duplicates.
 */
export async function recordInboundMessage(m: {
  phone: string;
  body: string;
  waMessageId?: string | null;
  replyToWaMessageId?: string | null;
  darazId?: string | number | null;
}): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.from("daraz_messages").insert({
    wa_message_id: m.waMessageId ?? null,
    direction: "in",
    phone: m.phone,
    body: m.body,
    reply_to_wa_message_id: m.replyToWaMessageId ?? null,
    daraz_id: m.darazId != null ? Number(m.darazId) : null,
  });
  if (!error) return true;
  // 23505 = unique_violation → this exact message was already processed.
  if ((error as { code?: string }).code === "23505") return false;
  throw error;
}

/**
 * Resolve which daraz product an inbound reply is about — ONLY by following
 * the quoted message id. Messages sent without replying are deliberately
 * unresolvable: quoting is the sole thread mechanism.
 */
export async function resolveThreadDarazId(
  quotedWaMessageId: string | null
): Promise<string | null> {
  if (!quotedWaMessageId) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("daraz_messages")
    .select("daraz_id")
    .eq("wa_message_id", quotedWaMessageId)
    .maybeSingle<{ daraz_id: number | null }>();
  return data?.daraz_id ? String(data.daraz_id) : null;
}

/**
 * Walk the WhatsApp quote-reply chain backwards from the newest reply
 * (each stored row knows the message it replied to) and return exactly
 * those messages, oldest first. This is the ONLY conversation context the
 * assistant receives — never the full history for a daraz_id.
 */
export async function getReplyChain(
  quotedWaMessageId: string | null,
  maxHops = 20
): Promise<Array<{ direction: string; body: string; created_at: string }>> {
  const admin = createAdminClient();
  const chain: Array<{
    direction: string;
    body: string;
    created_at: string;
    reply_to_wa_message_id: string | null;
  }> = [];
  const seen = new Set<string>();
  let nextId = quotedWaMessageId ?? null;

  while (nextId && !seen.has(nextId) && seen.size < maxHops) {
    seen.add(nextId);
    const { data } = await admin
      .from("daraz_messages")
      .select("direction, body, created_at, reply_to_wa_message_id")
      .eq("wa_message_id", nextId)
      .maybeSingle<{
        direction: string;
        body: string;
        created_at: string;
        reply_to_wa_message_id: string | null;
      }>();
    if (!data) break;
    chain.push(data);
    nextId = data.reply_to_wa_message_id;
  }

  if (nextId && !seen.has(nextId)) {
    console.log(`[Daraz WA] Reply chain truncated at ${seen.size} hop(s); older ancestor not found`);
  }
  return chain.reverse().map(({ direction, body, created_at }) => ({ direction, body, created_at }));
}

// ---------------------------------------------------------------------------
// Stock sync
// ---------------------------------------------------------------------------

export type StockSyncResult = {
  checked: number;
  updated: Array<{
    productId: number;
    darazId: string;
    name: string | null;
    from: number;
    to: number;
  }>;
  not_in_catalog: string[];
};

/**
 * Pushes Daraz's live stock onto every website product linked via
 * products.daraz_id. Product-level `stock` is set to the TOTAL sellable
 * stock across all Daraz skus; per-variant stocks are matched by
 * seller_sku so each variant's stock lands on the correct one.
 *
 * `catalog` may be passed in when the caller already fetched the Daraz
 * catalog (e.g. the consolidated sync-daraz route) so the full catalog is
 * only fetched ONCE across the whole sync. When omitted it fetches it.
 *
 * `onProgress` reports catalog/compare/update phases so callers (the
 * migration SSE route) can stream real progress to the admin UI.
 */
export async function syncListedProductStock(
  catalog?: ReturnType<typeof fetchAllDarazProducts> extends Promise<infer T> ? T : never,
  onProgress?: (p: { phase: "catalog" | "compare" | "update"; done: number; total: number }) => void
): Promise<StockSyncResult> {
  const admin = createAdminClient();
  const { data: linked, error } = await admin
    .from("products")
    .select("id, name, stock, daraz_id")
    .not("daraz_id", "is", null);
  if (error) throw error;

  const result: StockSyncResult = { checked: 0, updated: [], not_in_catalog: [] };
  const linkedCount = linked?.length ?? 0;

  let fetched = catalog;
  if (!fetched) {
    onProgress?.({ phase: "catalog", done: 0, total: linkedCount });
    fetched = await fetchAllDarazProducts("all", (p) => {
      // Forward page-by-page fetch progress so the UI bar crawls while the
      // (slow) Daraz catalog paginates in.
      const totalPages = p.total != null ? Math.ceil(p.total / 50) : p.page + 1;
      onProgress?.({ phase: "catalog", done: p.page, total: totalPages });
    });
  }
  const catalogProducts = fetched.products;

  const changed: Array<{ id: number; stock: number }> = [];
  for (const p of linked ?? []) {
    result.checked++;
    onProgress?.({ phase: "compare", done: result.checked, total: linkedCount });
    const darazId = String(p.daraz_id);
    const summary = catalogProducts[darazId];
    if (!summary) {
      // Vanished from Daraz — the removal flow (sync-ids → webhook) owns that.
      result.not_in_catalog.push(darazId);
      continue;
    }
    const from = p.stock ?? 0;
    const to = summary.stock;
    if (from !== to) {
      changed.push({ id: p.id, stock: to });
      result.updated.push({
        productId: p.id,
        darazId,
        name: summary.name_en,
        from,
        to,
      });
      console.log(`[Daraz Stock] product ${p.id} (${darazId}): ${from} -> ${to}`);
    }

    // Per-variant stock: match website variants to Daraz SKUs by seller_sku so
    // each variant's stock lands on the correct one (products with variants
    // keep stock at variant level, not on the product row).
    if (summary.skus.length > 0) {
      const skuStock = new Map<string, number>();
      for (const s of summary.skus) if (s.seller_sku != null) skuStock.set(s.seller_sku, s.stock);
      if (skuStock.size > 0) {
        const { data: variants } = await admin
          .from("product_variants")
          .select("id, sku, stock")
          .eq("product_id", p.id);
        const variantPushes: Array<{ id: number; stock: number }> = [];
        for (const v of variants ?? []) {
          if (!v.sku || !skuStock.has(v.sku)) continue;
          const vs = skuStock.get(v.sku)!;
          if (v.stock === vs) continue;
          variantPushes.push({ id: v.id, stock: Math.max(0, vs) });
        }
        if (variantPushes.length > 0) {
          await Promise.all(
            variantPushes.map(async ({ id, ...patch }) => {
              const { error } = await admin
                .from("product_variants")
                .update(patch)
                .eq("id", id);
              if (error) console.error(`[Daraz Stock] variant ${id} update failed:`, error.message);
            })
          );
        }
      }
    }
  }

  // Targeted UPDATEs (rows were selected moments earlier, so they exist).
  // NOTE: upsert() is unusable against this database right now — even
  // brand-new tables fail ON CONFLICT probes with bogus not-null errors
  // (Supabase platform ticket pending). Updates with bounded concurrency
  // + retries are verified to work.
  const failedIds: number[] = [];
  const CHUNK = 25;
  for (let i = 0; i < changed.length; i += CHUNK) {
    const chunk = changed.slice(i, i + CHUNK);
    onProgress?.({ phase: "update", done: Math.min(i, changed.length), total: changed.length });
    await Promise.all(
      chunk.map(async ({ id, stock }) => {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const { error } = await admin.from("products").update({ stock: Math.max(0, stock) }).eq("id", id);
          if (!error) return;
          console.error(`[Daraz Stock] product ${id} attempt ${attempt} failed:`, error.message);
          await new Promise((r) => setTimeout(r, 500 * attempt));
        }
        failedIds.push(id);
      })
    );
  }
  if (failedIds.length > 0) {
    throw new Error(`Stock update failed after retries for product(s): ${failedIds.join(", ")}`);
  }

  console.log(
    `[Daraz Stock] synced ${result.checked} linked product(s): ${result.updated.length} updated, ${result.not_in_catalog.length} not in catalog`
  );
  return result;
}
