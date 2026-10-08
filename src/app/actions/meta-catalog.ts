"use server";

import { requireAdmin } from "@/app/admin/actions";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  type Category,
  type MetaItem,
  type SyncResult,
  buildMetaItem,
  buildProductSets,
  catalogItemId,
  createMetaItems,
  ensureProductSets,
  firstImage,
  mainCategory,
} from "@/lib/meta-catalog";

const PRODUCT_COLUMNS =
  "id,name,slug,price,product_description,category_id,hidden";

const GRAPH_VERSION = "v26.0";

type Rows<T> = { data: T[] | null; error: { message: string } | null };

async function many<T>(rows: Rows<T>, label: string): Promise<T[]> {
  if (rows.error) throw new Error(`${label}: ${rows.error.message}`);
  return rows.data ?? [];
}

/**
 * Supabase caps a response at 1000 rows, so anything a full selection can
 * exceed (variant_options is ~2100 rows catalog-wide) has to walk the range.
 */
async function paged<T>(
  make: (from: number, to: number) => PromiseLike<Rows<T>>,
  label: string
): Promise<T[]> {
  const out: T[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const res = await make(from, from + PAGE - 1);
    if (res.error) throw new Error(`${label}: ${res.error.message}`);
    const rows = res.data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/**
 * Push one catalog item per selected product in a single items_batch call.
 * Same field builder as the CSV export, so the API payload cannot drift from
 * the file you upload in Commerce Manager.
 *
 * A single POST is deliberate: with a near-zero-traffic catalog Meta allows
 * roughly 8 items_batch calls per minute.
 */
export async function syncProductsToMetaCatalog(
  productIds: number[]
): Promise<SyncResult> {
  await requireAdmin();
  const sb = createAdminClient();

  if (!productIds.length) return { success: false, error: "No products selected" };

  const tokenRows = await many(
    await sb.from("instagram_tokens").select("access_token, access_expires_at").limit(1),
    "instagram_tokens"
  );
  const token = tokenRows[0]?.access_token;
  if (!token) {
    return { success: false, error: "Meta token missing — authorize in Settings → Integrations" };
  }
  if (
    tokenRows[0]?.access_expires_at &&
    Date.now() >= new Date(tokenRows[0].access_expires_at).getTime()
  ) {
    return { success: false, error: "Meta token expired — re-authorize in Settings → Integrations" };
  }

  const products = await many(
    await sb.from("products").select(PRODUCT_COLUMNS).in("id", productIds),
    "products"
  );

  const skipped: { id: number; reason: string }[] = [];
  for (const id of productIds) {
    const product = products.find((p) => p.id === id);
    if (!product) skipped.push({ id, reason: `Product ${id} not found` });
    else if (product.hidden) skipped.push({ id, reason: "Product is hidden" });
  }
  const active = products.filter((p) => !p.hidden);
  const activeIds = active.map((p) => p.id);
  if (!activeIds.length) {
    return { success: false, error: skipped[0]?.reason ?? "Nothing to send" };
  }

  const [variants, categories, productImages] = await Promise.all([
    paged(
      (from, to) =>
        sb
          .from("product_variants")
          .select("product_id,price,stock")
          .in("product_id", activeIds)
          .order("id")
          .range(from, to),
      "product_variants"
    ),
    many(await sb.from("categories").select("id,name,parent_id"), "categories"),
    paged(
      (from, to) =>
        sb
          .from("product_images")
          .select("product_id,image_url,sort_order")
          .in("product_id", activeIds)
          .range(from, to),
      "product_images"
    ),
  ]);

  // Collapsed to one item per product: price is the cheapest variant, stock is
  // the total. Products with no variants fall back to products.price.
  const priceByProduct = new Map<number, number>();
  const stockByProduct = new Map<number, number>();
  for (const variant of variants) {
    if (variant.price !== null) {
      const held = priceByProduct.get(variant.product_id);
      priceByProduct.set(
        variant.product_id,
        held === undefined ? variant.price : Math.min(held, variant.price)
      );
    }
    stockByProduct.set(
      variant.product_id,
      (stockByProduct.get(variant.product_id) ?? 0) + (variant.stock ?? 0)
    );
  }

  const categoryById = new Map<number, Category>(
    categories.map((c) => [c.id, c as Category])
  );
  const imageByProduct = firstImage(productImages, (r) => r.product_id);

  const items: MetaItem[] = [];
  const pushed: typeof active = [];
  for (const product of active) {
    const image = imageByProduct.get(product.id) ?? "";
    const price = priceByProduct.get(product.id) ?? product.price;
    if (!product.slug) skipped.push({ id: product.id, reason: "Product has no slug" });
    else if (!image) skipped.push({ id: product.id, reason: "Product has no image" });
    else if (price === null)
      skipped.push({ id: product.id, reason: "Neither the product nor its variants have a price" });
    else {
      items.push(
        buildMetaItem({
          id: catalogItemId(product.id),
          name: product.name,
          description: product.product_description ?? "",
          link: `${process.env.NEXT_PUBLIC_APP_URL}/product/${product.slug}`,
          imageLink: image,
          price,
          stock: stockByProduct.get(product.id) ?? 0,
          mainCategory: mainCategory(categoryById, product.category_id),
        })
      );
      pushed.push(product);
    }
  }
  if (!items.length) {
    return { success: false, error: skipped[0]?.reason ?? "Nothing to send" };
  }

  // ponytail: one POST per run (rate limit is ~8 calls/min); chunk when the
  // catalog outgrows Meta's 5000-item cap.
  if (items.length > 5000) {
    return {
      success: false,
      error: `Refusing to send ${items.length} items in one batch — Meta caps a batch at 5000`,
    };
  }

  try {
    const handles = await createMetaItems(items, token);
    const pushedIds = pushed.map((p) => p.id);

    const { error } = await sb
      .from("products")
      .update({ whatsapp_pushed_at: new Date().toISOString() })
      .in("id", pushedIds);
    if (error) {
      // The push landed; keep the marker visible rather than lose it.
      return {
        success: false,
        error: `Pushed to Meta but could not record it: ${error.message}`,
      };
    }

    // Sets are cosmetic groupings — never let them fail a push that landed.
    let sets;
    try {
      sets = await ensureProductSets(buildProductSets(categories, pushed), token);
    } catch (e) {
      sets = {
        created: 0,
        existing: 0,
        empty: 0,
        error: e instanceof Error ? e.message : String(e),
      };
    }

    return {
      success: true,
      handles,
      items: items.length,
      products: pushedIds.length,
      skipped,
      sets,
    };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Single-product entry point kept for the row action; same code path. */
export async function syncProductToMetaCatalog(productId: number): Promise<SyncResult> {
  return syncProductsToMetaCatalog([productId]);
}

type RemoveBatchResult = {
  success: boolean;
  items?: number;
  products?: number;
  skipped?: Array<{ id: number; reason: string }>;
  error?: string;
};

/**
 * Deletes multiple products from the Meta catalog and clears whatsapp_pushed_at.
 * A stale local marker (item already gone on Meta's side) still clears.
 */
export async function removeProductsFromMetaCatalog(
  productIds: number[]
): Promise<RemoveBatchResult> {
  await requireAdmin();
  if (!productIds.length) return { success: false, error: "No product IDs provided" };
  const sb = createAdminClient();

  const tokenRows = await many(
    await sb.from("instagram_tokens").select("access_token, access_expires_at").limit(1),
    "instagram_tokens"
  );
  const token = tokenRows[0]?.access_token;
  if (!token) {
    return { success: false, error: "Meta token missing — authorize in Settings → Integrations" };
  }
  if (
    tokenRows[0]?.access_expires_at &&
    Date.now() >= new Date(tokenRows[0].access_expires_at).getTime()
  ) {
    return { success: false, error: "Meta token expired — re-authorize in Settings → Integrations" };
  }

  const { data: products, error: productsError } = await sb
    .from("products")
    .select("id, whatsapp_pushed_at")
    .in("id", productIds);
  if (productsError) {
    return { success: false, error: productsError.message };
  }
  const pushed = (products ?? []).filter((p) => p.whatsapp_pushed_at);
  const notPushed = (products ?? []).filter((p) => !p.whatsapp_pushed_at);

  const skipped = [
    ...notPushed.map((p) => ({ id: p.id, reason: "This product isn't in the WhatsApp catalog" })),
  ];
  if (!pushed.length) {
    return { success: false, error: skipped[0]?.reason ?? "Nothing to remove" };
  }

  const catalogId = process.env.META_CATALOG_ID;
  if (!catalogId) return { success: false, error: "Missing META_CATALOG_ID" };

  const requests = pushed.map((p) => ({ method: "DELETE" as const, data: { id: catalogItemId(p.id) } }));

  if (requests.length > 5000) {
    return {
      success: false,
      error: `Refusing to remove ${requests.length} items in one batch — Meta caps a batch at 5000`,
    };
  }

  const body = new URLSearchParams();
  body.set("item_type", "PRODUCT_ITEM");
  body.set("requests", JSON.stringify(requests));
  body.set("access_token", token);

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${catalogId}/items_batch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }
    );
    const payload = (await response.json()) as { error?: { message: string } };
    if (!response.ok || payload.error) {
      throw new Error(payload.error?.message ?? `Meta responded ${response.status}`);
    }
  } catch (e) {
    const message = e instanceof Error ? e.message.toLowerCase() : "";
    if (
      !message.includes("not found") &&
      !message.includes("does not exist") &&
      !message.includes("no product")
    ) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
    // Stale local marker — nothing to delete on Meta's side. Fall through.
  }

  const pushedIds = pushed.map((p) => p.id);
  const { error } = await sb.from("products").update({ whatsapp_pushed_at: null }).in("id", pushedIds);
  if (error) {
    return { success: false, error: `Removed from Meta but could not clear the marker: ${error.message}` };
  }
  return { success: true, items: pushed.length, products: pushed.length, skipped };
}

/**
 * Deletes a product's item from the Meta catalog and clears whatsapp_pushed_at.
 * A stale local marker (item already gone on Meta's side) still clears.
 */
export async function removeProductFromMetaCatalog(
  productId: number
): Promise<{ success: boolean; items?: number; error?: string }> {
  const res = await removeProductsFromMetaCatalog([productId]);
  if (!res.success) return { success: false, items: res.items, error: res.error };
  return { success: true, items: res.items };
}
