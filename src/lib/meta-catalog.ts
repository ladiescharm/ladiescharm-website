/**
 * Single source of truth for turning a Supabase product into a Meta catalog
 * item. The CSV export (scripts/fill-product-catalog.ts) and the items_batch
 * server action (src/app/actions/meta-catalog.ts) both build their fields here
 * so the uploaded file and the API payload cannot drift apart.
 *
 * One catalog item per product: variants collapse into a single row, so each
 * product shows up exactly once, under its own category.
 */

export const BRAND = "Ladies Charm";
export const CURRENCY = "PKR";
export const MAX_TITLE = 200;

const VARIANTS_NUDGE = "Visit the link above for more variants and discounts.";

/**
 * The catalog `id`, where the per-variant SKU used to live, carries this
 * pointer instead. Prefixed with the product id because Meta upserts by id —
 * the bare sentence on every row would collapse the whole catalog into one item.
 */
export function catalogItemId(productId: number): string {
  return `${productId} • ${VARIANTS_NUDGE}`;
}

/** A fully-built catalog row — flat, so it maps 1:1 onto CSV columns. */
export type MetaItem = Record<string, string | number>;

export type Category = { id: number; name: string; parent_id: number | null };

/**
 * The main category a product sits under — "Beads", not "Beads > Glass Beads".
 * Subcategories are deliberately not sent: every product belongs to exactly one
 * main category. Walks to the root, capped at 10 steps so a cyclic parent_id
 * cannot hang the caller.
 */
export function mainCategory(
  categoryById: Map<number, Category>,
  categoryId: number | null
): string {
  let name = "";
  let id = categoryId;
  for (let depth = 0; id !== null && depth < 10; depth++) {
    const row = categoryById.get(id);
    if (!row) break;
    name = row.name;
    id = row.parent_id;
  }
  return name;
}

/** Trim a long product name to Meta's 200-char title cap. */
export function fitTitle(name: string): string {
  if (name.length <= MAX_TITLE) return name;
  return `${name.slice(0, MAX_TITLE - 3).trimEnd()}...`;
}

/** Meta wants a bare number plus ISO code: no thousands comma, no float noise. */
export function formatPrice(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export type MetaItemInput = {
  /** `<product id>-<nudge>` — one item per product, unique catalog-wide. */
  id: string;
  name: string;
  description: string;
  link: string;
  imageLink: string;
  price: number | null;
  stock: number;
  /** Main category only, e.g. "Beads". Meta caps product_type at 750. */
  mainCategory: string;
};

export function buildMetaItem(input: MetaItemInput): MetaItem {
  return {
    id: input.id,
    title: fitTitle(input.name),
    description: input.description,
    availability: "in stock",
    condition: "new",
    link: input.link,
    image_link: input.imageLink,
    brand: BRAND,
    price: input.price === null ? "" : `${formatPrice(input.price)} ${CURRENCY}`,
    product_type: input.mainCategory.slice(0, 750),
    quantity_to_sell_on_facebook: Math.max(1, input.stock),
    gender: "female",
    age_group: "adult",
  };
}

/** First image per parent, honouring sort_order. */
export function firstImage<T extends { image_url: string; sort_order: number }>(
  rows: T[],
  key: (row: T) => number
): Map<number, string> {
  const best = new Map<number, T>();
  for (const row of rows) {
    const k = key(row);
    const held = best.get(k);
    if (!held || row.sort_order < held.sort_order) best.set(k, row);
  }
  return new Map([...best].map(([k, row]) => [k, row.image_url]));
}

const GRAPH_VERSION = "v26.0";

/**
 * Push items into the catalog via items_batch. Returns Meta's async handles —
 * resolve the result later with the Catalog Batch API, the POST itself only
 * acknowledges that the batch was accepted.
 */
export async function createMetaItems(
  items: MetaItem[],
  accessToken: string
): Promise<string[]> {
  const catalogId = process.env.META_CATALOG_ID;
  if (!accessToken) throw new Error("Missing Meta catalog access token");
  if (!catalogId) throw new Error("Missing META_CATALOG_ID");
  if (items.length === 0) throw new Error("Refusing to send an empty batch");

  const post = async (method: "CREATE" | "UPDATE"): Promise<string[]> => {
    const body = new URLSearchParams();
    body.set("item_type", "PRODUCT_ITEM");
    body.set("requests", JSON.stringify(items.map((data) => ({ method, data }))));
    body.set("access_token", accessToken);

    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${catalogId}/items_batch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }
    );
    const payload = (await response.json()) as {
      handles?: string[];
      error?: { message: string };
    };
    if (!response.ok || payload.error) {
      throw new Error(payload.error?.message ?? `Meta responded ${response.status}`);
    }
    return payload.handles ?? [];
  };

  let handles: string[];
  try {
    handles = await post("CREATE");
  } catch (error) {
    // Pressing the button twice must update, not fail: the ids already exist.
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("already exist") || message.includes("duplicate")) {
      handles = await post("UPDATE");
    } else {
      throw error;
    }
  }

  // Meta returns 0 or 1 handles; an empty array means nothing was ingested.
  if (handles.length === 0 || !handles[0]) {
    throw new Error("Meta accepted the batch but ingested nothing");
  }
  return handles;
}

export type ProductSetSpec = { name: string; filter: string };

export type ProductSetResult = {
  /** Sets this run created. */
  created: number;
  /** Sets that already had our name — skipped, not verified against their filter. */
  existing: number;
  /** Meta refused the set because no catalog item matches it yet. */
  empty: number;
  /** The items landed; only the set step blew up. */
  error?: string;
};

/** Suffix for the success toast — the sets step never fails the push, only notes. */
export function setSuffix(sets?: ProductSetResult): string {
  if (!sets) return "";
  if (sets.error) return ` — sets failed: ${sets.error}`;
  if (sets.created === 0 && sets.empty === 0) return "";
  const parts: string[] = [];
  if (sets.created) parts.push(`${sets.created} new set(s)`);
  if (sets.empty) parts.push(`${sets.empty} skipped (empty)`);
  return ` — ${parts.join(", ")}`;
}

/**
 * One set per main category that actually owns a catalog product, filtered on
 * the exact `product_type` those products carry. No subcategories: a product
 * appears in its own main category and nowhere else.
 *
 * Pass only products that were really pushed — Meta refuses to create a set
 * that currently matches zero catalog items (error_subcode 1798130).
 */
export function buildProductSets(
  categories: Category[],
  catalogProducts: { category_id: number | null }[]
): ProductSetSpec[] {
  const categoryById = new Map<number, Category>(categories.map((c) => [c.id, c]));

  const paths = new Set<string>();
  for (const product of catalogProducts) {
    if (product.category_id === null) continue;
    const path = mainCategory(categoryById, product.category_id);
    if (path) paths.add(path);
  }

  return [...paths]
    .sort()
    .map((name) => ({
      name,
      filter: JSON.stringify({ product_type: { eq: name } }),
    }));
}

/**
 * Create the product sets that are not in the catalog yet.
 *
 * Meta will not return an existing set's `filter` and rejects a duplicate
 * filter outright (10803), so names are the only idempotency available: a
 * rename or a restructured category leaves the old filter in place until that
 * set is deleted by hand and this is re-run.
 * ponytail: sequential POSTs — /product_sets_batch exists but is undocumented.
 */
export async function ensureProductSets(
  specs: ProductSetSpec[],
  accessToken: string
): Promise<ProductSetResult> {
  const catalogId = process.env.META_CATALOG_ID;
  if (!accessToken) throw new Error("Missing Meta catalog access token");
  if (!catalogId) throw new Error("Missing META_CATALOG_ID");
  if (specs.length === 0) return { created: 0, existing: 0, empty: 0 };

  const base = `https://graph.facebook.com/${GRAPH_VERSION}/${catalogId}/product_sets`;
  const names = new Set<string>();
  // Graph rejects limit above 100 on this edge, so walk paging.next — missing
  // an existing set here would silently create a second one with the same name.
  let next = `${base}?fields=id,name&limit=100&access_token=${encodeURIComponent(accessToken)}`;
  while (next) {
    const response = await fetch(next);
    const payload = (await response.json()) as {
      data?: { id: string; name: string }[];
      paging?: { next?: string };
      error?: { message: string };
    };
    if (!response.ok || payload.error) {
      throw new Error(payload.error?.message ?? `Meta responded ${response.status}`);
    }
    for (const set of payload.data ?? []) names.add(set.name);
    next = payload.paging?.next ?? "";
  }

  let created = 0;
  let existing = 0;
  let pending: ProductSetSpec[] = [];
  for (const spec of specs) {
    if (names.has(spec.name)) {
      existing += 1;
    } else {
      pending.push(spec);
    }
  }

  // items_batch ingests asynchronously — a set POSTed seconds after the items
  // matches nothing yet and Meta rejects it as an empty product set (1798130).
  // The first push after a wipe would silently lose every set, so give the
  // empties a few backoff passes until the items land.
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let empty = 0;
  for (let attempt = 0; pending.length > 0; attempt++) {
    const retry: ProductSetSpec[] = [];
    for (const spec of pending) {
      const body = new URLSearchParams();
      body.set("name", spec.name);
      body.set("filter", spec.filter);
      body.set("access_token", accessToken);

      const response = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const payload = (await response.json()) as {
        id?: string;
        error?: { message: string; code?: number; error_subcode?: number };
      };
      if (payload.id) {
        names.add(spec.name);
        created += 1;
      } else if (payload.error?.code === 10803) {
        // A set with this exact filter already exists under another name.
        names.add(spec.name);
        existing += 1;
      } else if (payload.error?.error_subcode === 1798130) {
        // Items not ingested yet — retry on the next pass.
        retry.push(spec);
      } else {
        const message = payload.error?.message ?? `Meta responded ${response.status}`;
        const code = payload.error?.code ? ` (${payload.error.code})` : "";
        throw new Error(`product set "${spec.name}": ${message}${code}`);
      }
    }
    pending = retry;
    if (pending.length === 0) break;
    if (attempt >= 5) break;
    await sleep(10_000);
  }
  empty = pending.length;
  // ponytail: ~1min budget for the async ingestion race; if a huge catalog
  // outgrows it, re-running the push (or check-sets) creates the leftovers.

  return { created, existing, empty };
}

export type SyncResult =
  | {
      success: true;
      handles: string[];
      items: number;
      products: number;
      skipped: { id: number; reason: string }[];
      sets?: ProductSetResult;
    }
  | { success: false; error: string };
