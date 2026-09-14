import { createAdminClient } from "@/utils/supabase/admin";
import { mapWithConcurrency } from "@/lib/concurrency";

// Daraz Open Platform (PK) client: signing, OAuth tokens, signed GET.
// Signature = uppercase HMAC-SHA256 over apiPath + sorted "keyvalue" concat.

const DARAZ_API_BASE = "https://api.daraz.pk/rest";
const APP_KEY = process.env.DARAZ_APP_KEY;
const APP_SECRET = process.env.DARAZ_APP_SECRET;

export function isDarazConfigured(): boolean {
  return Boolean(APP_KEY && APP_SECRET);
}

async function sign(apiPath: string, params: Record<string, string>): Promise<string> {
  if (!APP_KEY || !APP_SECRET) throw new Error("DARAZ_APP_KEY/DARAZ_APP_SECRET not configured");
  const concat = Object.entries(params)
    .filter(([k]) => k !== "sign")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}${v}`)
    .join("");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(APP_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(apiPath + concat));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export async function darazGet<T = unknown>(
  apiPath: string,
  businessParams: Record<string, string> = {},
  accessToken?: string,
  actionLabel?: string
): Promise<T> {
  if (!APP_KEY) throw new Error("DARAZ_APP_KEY not configured");
  const params: Record<string, string> = {
    app_key: APP_KEY,
    timestamp: String(Date.now()),
    sign_method: "sha256",
    ...businessParams,
    ...(accessToken ? { access_token: accessToken } : {}),
  };
  const signValue = await sign(apiPath, params);
  const url = `${DARAZ_API_BASE}${apiPath}?${new URLSearchParams({ ...params, sign: signValue })}`;
  const action = actionLabel ?? apiPath;

  console.log(`[Daraz] ${action} → GET ${url}`);
  const startedAt = Date.now();
  try {
    const res = await fetch(url, { cache: "no-store" });
    const text = await res.text();
    console.log(`[Daraz] ${action} ← ${res.status} (${Date.now() - startedAt}ms, ${text.length} bytes)`);
    return JSON.parse(text) as T;
  } catch (err) {
    console.error(`[Daraz] ${action} ← FAILED (${Date.now() - startedAt}ms):`, err instanceof Error ? err.message : err);
    throw err;
  }
}

/** Signed POST — same auth/sign as darazGet but sends params in the body. */
export async function darazPost<T = unknown>(
  apiPath: string,
  businessParams: Record<string, string>,
  accessToken: string,
  actionLabel?: string
): Promise<T> {
  if (!APP_KEY) throw new Error("DARAZ_APP_KEY not configured");
  const params: Record<string, string> = {
    app_key: APP_KEY,
    timestamp: String(Date.now()),
    sign_method: "sha256",
    ...businessParams,
    access_token: accessToken,
  };
  const signValue = await sign(apiPath, params);
  const body = new URLSearchParams({ ...params, sign: signValue });
  const action = actionLabel ?? apiPath;

  console.log(`[Daraz] ${action} → POST ${DARAZ_API_BASE}${apiPath}`);
  const startedAt = Date.now();
  try {
    const res = await fetch(`${DARAZ_API_BASE}${apiPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
    const text = await res.text();
    console.log(`[Daraz] ${action} ← ${res.status} (${Date.now() - startedAt}ms, ${text.length} bytes)`);
    return JSON.parse(text) as T;
  } catch (err) {
    console.error(`[Daraz] ${action} ← FAILED (${Date.now() - startedAt}ms):`, err instanceof Error ? err.message : err);
    throw err;
  }
}

/**
 * Set a Daraz SKU's absolute quantity via /product/price_quantity/update.
 * Matched by ItemId + SellerSku (SkuId not stored/required for this update).
 */
export async function updateDarazStock(
  itemId: string,
  sellerSku: string,
  quantity: number
): Promise<{ code?: string; message?: string }> {
  const accessToken = await getValidAccessToken();
  const payload = `<Request><Product><Skus><Sku><ItemId>${itemId}</ItemId><SellerSku>${sellerSku}</SellerSku><Quantity>${quantity}</Quantity></Sku></Skus></Product></Request>`;
  const res = await darazPost<{ code?: string; message?: string }>(
    "/product/price_quantity/update",
    { payload },
    accessToken,
    `price_quantity/update ${itemId}/${sellerSku} → ${quantity}`
  );
  if (res.code && res.code !== "0") {
    throw new Error(`Daraz /product/price_quantity/update error ${res.code}: ${res.message ?? "unknown"}`);
  }
  return res;
}

type DarazRawProduct = Record<string, unknown>;

export type DarazSkuSummary = {
  seller_sku: string | null;
  price: number | null;
  special_price: number | null;
  stock: number;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  /** Sale properties keyed by variation name, e.g. { Size: "5 - 7 Items" }. */
  options: Record<string, string>;
  images: string[];
};

export type DarazProductSummary = {
  item_id: string;
  name_en: string | null;
  description_en: string | null;
  short_description_en: string | null;
  brand: string | null;
  category_id: number | null;
  status: string | null;
  price: number | null;
  special_price: number | null;
  stock: number;
  sku: string | null;
  images: string[];
  skus: DarazSkuSummary[];
};

function parseImages(raw: unknown): string[] {
  // /products/get returns an array; /product/item/get returns a JSON-encoded string.
  const collect = (): string[] => {
    if (Array.isArray(raw)) return raw.filter((i): i is string => typeof i === "string");
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((i): i is string => typeof i === "string") : [];
      } catch {
        return [];
      }
    }
    return [];
  };
  return Array.from(new Set(collect()));
}

/** Sellable stock across both payload shapes (/products/get vs /product/item/get). */
function skuStock(sku: Record<string, unknown>): number {
  const direct = Number(sku.sellableStock ?? sku.Available ?? sku.quantity);
  if (!Number.isNaN(direct)) return direct;
  const warehouses = Array.isArray(sku.multiWarehouseInventories)
    ? (sku.multiWarehouseInventories as Record<string, unknown>[])
    : [];
  return warehouses.reduce((sum, w) => sum + (Number(w.quantity) || 0), 0);
}

/**
 * Daraz repeats a shared segment in every SKU option value, e.g.
 * "Red, S" / "Red, M" / "Red, L" or "S, Red" / "M, Red". Strip the common
 * left/right part (comma included) so downstream filters see only the varying
 * token. ponytail: single comma split, no multi-segment handling.
 */
function stripCommonVariantPart(values: string[]): string[] {
  const trimmed = values.map((v) => v.trim());
  const before = trimmed.map((v) => v.split(",")[0].trim());
  const after = trimmed.map((v) => (v.includes(",") ? v.slice(v.indexOf(",") + 1).trim() : ""));
  const distinctBefore = new Set(before).size;
  const distinctAfter = new Set(after).size;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  if (distinctBefore === 1 && distinctAfter > 1) {
    return trimmed.map((v) => v.replace(new RegExp(`^${escape(before[0])}\\s*,\\s*`), ""));
  }
  if (distinctAfter === 1 && distinctBefore > 1) {
    return trimmed.map((v) => v.replace(new RegExp(`\\s*,\\s*${escape(after[0])}$`), ""));
  }
  return trimmed;
}

function normalizeSkuOptions(skus: DarazSkuSummary[]): DarazSkuSummary[] {
  if (skus.length === 0) return skus;
  const keys = Array.from(new Set(skus.flatMap((s) => Object.keys(s.options))));
  const cleanedByKey: Record<string, string[]> = {};
  for (const k of keys) {
    cleanedByKey[k] = stripCommonVariantPart(skus.map((s) => s.options[k] ?? ""));
  }
  return skus.map((s, i) => {
    const options: Record<string, string> = {};
    for (const k of keys) options[k] = cleanedByKey[k][i] ?? "";
    return { ...s, options };
  });
}

function summarizeProduct(raw: DarazRawProduct): DarazProductSummary {
  const attrs = (raw.attributes ?? {}) as Record<string, unknown>;
  const rawSkus = Array.isArray(raw.skus) ? (raw.skus as Record<string, unknown>[]) : [];
  const first = rawSkus[0] ?? {};
  const num = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const skus: DarazSkuSummary[] = rawSkus.map((s) => ({
    seller_sku: (s.SellerSku as string) ?? null,
    price: num(s.price),
    special_price: num(s.special_price),
    stock: skuStock(s),
    weight: num(s.package_weight),
    length: num(s.package_length),
    width: num(s.package_width),
    height: num(s.package_height),
    options:
      s.saleProp && typeof s.saleProp === "object" && !Array.isArray(s.saleProp)
        ? Object.fromEntries(
            Object.entries(s.saleProp as Record<string, unknown>).map(([k, v]) => [k, String(v)])
          )
        : {},
    images: parseImages(s.Images),
  }));
  const normalizedSkus = normalizeSkuOptions(skus);
  // Market images are Daraz's primary listing shots — they lead so the
  // website's 0th index (card/preview hero) uses them.
  const allImages = [
    ...(Array.isArray(raw.marketImages) ? (raw.marketImages as unknown[]) : []),
    ...(Array.isArray(raw.images) ? (raw.images as unknown[]) : []),
  ];
  return {
    item_id: String(raw.item_id),
    name_en: (attrs.name_en as string) ?? (attrs.name as string) ?? null,
    description_en: (attrs.description_en as string) ?? (attrs.description as string) ?? null,
    short_description_en: (attrs.short_description_en as string) ?? null,
    brand: (attrs.brand as string) ?? null,
    category_id: raw.primary_category != null ? Number(raw.primary_category) : null,
    status: (raw.status as string) ?? null,
    price: first.price != null ? Number(first.price) : null,
    special_price: first.special_price != null ? Number(first.special_price) : null,
    stock: skus.reduce((sum, s) => sum + s.stock, 0),
    sku: (first.SellerSku as string) ?? null,
    images: parseImages(allImages),
    skus: normalizedSkus,
  };
}

/** Single-item detail via /product/item/get. */
export async function fetchDarazProduct(itemId: string): Promise<DarazProductSummary> {
  const accessToken = await getValidAccessToken();
  const res = await darazGet<{ code?: string; message?: string; data?: DarazRawProduct }>(
    "/product/item/get",
    { item_id: itemId },
    accessToken,
    `product/item/get ${itemId}`
  );
  if (res.code && res.code !== "0") {
    throw new Error(`Daraz /product/item/get error ${res.code}: ${res.message ?? "unknown"}`);
  }
  if (!res.data) throw new Error(`daraz item ${itemId} not found`);
  return summarizeProduct(res.data);
}

// Catalog walk via /products/get — used for full syncs. For a single item
// prefer fetchDarazProduct (/product/item/get).
export type FetchProgress = { page: number; total: number | null; fetched: number };

// Offset-based pagination means every page is independently fetchable once we
// know the total, so pages after the first run concurrently. Kept modest —
// Daraz's API doesn't document a QPS limit, so this trades some speed for
// not risking a throttle/ban on a bulk sync.
const CATALOG_PAGE_CONCURRENCY = 4;

/** Mandatory attribute names that live on the <Sku>, not in <Attributes>. */
const SKU_LEVEL_ATTRIBUTES = new Set([
  "SellerSku",
  "quantity",
  "price",
  "special_price",
  "package_content",
  "package_weight",
  "package_length",
  "package_width",
  "package_height",
  "__images__",
]);

/** One entry from /category/attributes/get for a leaf category. */
export type DarazCategoryAttribute = {
  name: string;
  label: string;
  input_type: string; // text | richText | singleSelect | multiSelect | enumInput | multiEnumInput | ...
  is_mandatory: number;
  is_sale_prop?: number;
  options?: { name?: string; label?: string }[];
};

/** Valid option values for a schema attribute (names preferred, label fallback). */
function darazAttrOptions(attr: DarazCategoryAttribute): string[] {
  return (attr.options ?? []).map((o) => o.name ?? o.label ?? "").filter(Boolean);
}

/** Fetch the attribute schema for a leaf category (/category/attributes/get). */
export async function getDarazCategoryAttributes(categoryId: number): Promise<DarazCategoryAttribute[]> {
  const accessToken = await getValidAccessToken();
  const res = await darazGet<{ code?: string; message?: string; data?: DarazCategoryAttribute[] }>(
    "/category/attributes/get",
    { primary_category_id: String(categoryId), language_code: "en_US" },
    accessToken,
    "category/attributes/get"
  );
  if (res.code && res.code !== "0") {
    throw new Error(`Daraz error ${res.code}: ${res.message ?? JSON.stringify(res)}`);
  }
  return Array.isArray(res.data) ? res.data : [];
}

/**
 * Drop attribute values the category schema rejects: unknown keys and values
 * that aren't valid options for enum/select attributes (skipped for free-text
 * and numeric types). SKU-level keys are returned untouched so the Sku builder
 * can emit them; callers that feed <Attributes> should skip them.
 */
export function sanitizeDarazAttributes(
  attributes: Record<string, string>,
  schema: DarazCategoryAttribute[]
): Record<string, string> {
  if (schema.length === 0) return attributes;
  const known = new Map(schema.map((a) => [a.name, a]));
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(attributes)) {
    const value = raw.trim();
    if (!value || key.trim() === "") continue;
    const attr = known.get(key);
    if (!attr || SKU_LEVEL_ATTRIBUTES.has(key)) continue;
    const options = darazAttrOptions(attr);
    if (options.length === 0 || ["text", "richText", "numeric", "img", "date"].includes(attr.input_type)) {
      out[key] = value;
      continue;
    }
    const allowed = new Set(options);
    if (attr.input_type.startsWith("multi")) {
      const valid = value.split(/[,/]/).map((s) => s.trim()).filter((s) => allowed.has(s));
      if (valid.length) out[key] = valid.join(",");
    } else if (allowed.has(value)) {
      out[key] = value;
    }
  }
  return out;
}

/** Add missing mandatory <Attributes> entries: first valid option for
 * select/enum attrs; for `_en` fields copy the base-language value. Sale-prop
 * attributes are left out — they belong per-SKU, not in <Attributes>. */
export function ensureMandatoryDarazAttributes(
  attributes: Record<string, string>,
  schema: DarazCategoryAttribute[]
): Record<string, string> {
  const out = { ...attributes };
  for (const attr of schema) {
    if (attr.is_mandatory && attr.is_sale_prop !== 1 && !SKU_LEVEL_ATTRIBUTES.has(attr.name) && !out[attr.name]) {
      const first = darazAttrOptions(attr)[0];
      if (first) {
        out[attr.name] = first;
      } else if (attr.name.endsWith("_en")) {
        const base = attr.name.replace(/_en$/, "");
        if (out[base]) out[attr.name] = out[base];
      }
    }
  }
  return out;
}

/** Map one store SKU's options string ("Size:Adult/Variant:6") to category
 * sale-prop tags, validating values against the category's option list. Each
 * sale prop gets a value; unrecognized values fall back to the first option. */
export function mapSkusToDarazVariations(
  options: string,
  saleProps: DarazCategoryAttribute[]
): Record<string, string> {
  const store = options
    .split("/")
    .map((p) => p.split(":"))
    .filter((p) => p.length === 2 && p[1].trim())
    .map(([k, v]) => [k.trim(), v.trim()] as const);
  const tags: Record<string, string> = {};
  for (const prop of saleProps) {
    const allowed = new Set(darazAttrOptions(prop));
    let value = store.find(([k]) => k.toLowerCase() === prop.name.toLowerCase())?.[1];
    if (value && !allowed.has(value)) value = undefined;
    if (!value) value = store.find(([, v]) => allowed.has(v))?.[1];
    tags[prop.name] = value ?? darazAttrOptions(prop)[0];
  }
  return tags;
}

/** Group SKUs with identical sale-prop values; when every SKU collapses to the
 * same variation (or the category has no sale props), merge into one SKU with
 * summed quantity and the lowest price. Returns [skus, collapsed]. */
export function collapseDarazSkus<T extends { variation: Record<string, string>; stock: number; price: number }>(
  skus: T[]
): [T[], boolean] {
  const merged = new Map<string, T>();
  for (const sku of skus) {
    const key = Object.entries(sku.variation).sort().map(([k, v]) => `${k}=${v}`).join("|");
    const existing = merged.get(key);
    if (existing) {
      (existing as { stock: number }).stock += sku.stock;
      (existing as { price: number }).price = Math.min(existing.price, sku.price);
    } else {
      merged.set(key, { ...sku });
    }
  }
  const result = [...merged.values()];
  return [result, result.length < skus.length];
}

/** Build the XML payload for /product/create, matching the canonical Daraz
 * shape (as in easydaraz's working example): PrimaryCategory + Attributes at
 * product level; per-SKU lowercase package/price/quantity tags, and images
 * per-SKU (each SKU needs its own image). */
export function buildProductCreatePayload(opts: {
  categoryId: number;
  attributes: Record<string, string>;
  skus: {
    sellerSku: string;
    price: number;
    specialPrice?: number | null;
    stock: number;
    variation: Record<string, string>; // category sale-prop tags, e.g. { bracelet_size: "M" }
    image?: string; // per-SKU main image URL
  }[];
  images: string[];
  packageDims?: {
    weight?: number | null;
    length?: number | null;
    width?: number | null;
    height?: number | null;
  };
  packageContent?: string;
}): string {
  const attrs = Object.entries(opts.attributes)
    .filter(([k]) => !SKU_LEVEL_ATTRIBUTES.has(k))
    .map(([k, v]) => `<${k}><![CDATA[${v}]]></${k}>`)
    .join("");
  const pd = opts.packageDims ?? {};
  const packageContent = opts.packageContent ?? "1 x item";
  const skus = opts.skus
    .map((s) => {
      const dims = [
        pd.length != null ? `<package_length>${pd.length}</package_length>` : "",
        pd.width != null ? `<package_width>${pd.width}</package_width>` : "",
        pd.height != null ? `<package_height>${pd.height}</package_height>` : "",
        pd.weight != null ? `<package_weight>${pd.weight}</package_weight>` : "",
      ].join("");
      const variation = Object.entries(s.variation)
        .filter(([k, v]) => k && v)
        .map(([k, v]) => `<${k}><![CDATA[${v}]]></${k}>`)
        .join("");
      const skuImage = s.image || opts.images[0];
      const images = skuImage
        ? `<Images><Image><![CDATA[${skuImage}]]></Image></Images>`
        : "";
      return `<Sku><SellerSku><![CDATA[${s.sellerSku}]]></SellerSku>${variation}<quantity>${s.stock}</quantity><price>${s.price}</price>${s.specialPrice != null && s.specialPrice > 0 ? `<special_price>${s.specialPrice}</special_price>` : ""}${dims}<package_content><![CDATA[${packageContent}]]></package_content>${images}</Sku>`;
    })
    .join("");

  return `<Request><Product><PrimaryCategory>${opts.categoryId}</PrimaryCategory><SPUId/><AssociatedSku/><Attributes>${attrs}</Attributes><Skus>${skus}</Skus></Product></Request>`;
}

export async function createDarazProduct(xmlPayload: string) {
  const accessToken = await getValidAccessToken();
  console.log(`[Daraz] product/create payload:\n${xmlPayload}`);
  const res = await darazPost<{ code?: string; message?: string; detail?: string; data?: { item_id?: string } }>(
    "/product/create",
    { payload: xmlPayload },
    accessToken,
    "product/create"
  );
  if (res.code && res.code !== "0") {
    console.error(`[Daraz] product/create ERROR ${res.code}: ${res.message ?? ""} ${res.detail ?? ""} (raw: ${JSON.stringify(res)})`);
    throw new Error(`Daraz error ${res.code}: ${res.message ?? JSON.stringify(res)}`);
  }
  return res.data;
}

/** Migrate an external image to Daraz's CDN (/image/migrate). The returned URL
 * (hosted on Daraz) is what product/create accepts — external hosts like
 * Supabase storage are rejected. */
export async function migrateDarazImage(url: string): Promise<string> {
  const accessToken = await getValidAccessToken();
  const payload = `<Request><Image><Url>${url}</Url></Image></Request>`;
  const res = await darazPost<{ code?: string; message?: string; data?: { url?: string; image?: { url?: string } } }>(
    "/image/migrate",
    { payload },
    accessToken,
    `image/migrate ${url}`
  );
  if (res.code && res.code !== "0") {
    throw new Error(`Daraz error ${res.code}: ${res.message ?? "image migrate failed"}`);
  }
  const migratedUrl = res.data?.url ?? res.data?.image?.url;
  if (!migratedUrl) throw new Error("Daraz image migrate returned no URL");
  return migratedUrl;
}

type DarazCategoryNode = {
  category_id: number;
  name_en?: string;
  name?: string;
  /** Response uses `children`; older payloads used `childrens`. */
  leaf?: boolean;
  children?: DarazCategoryNode[];
  childrens?: DarazCategoryNode[];
};

const categoryChildren = (n: DarazCategoryNode): DarazCategoryNode[] => n.children ?? n.childrens ?? [];
const isLeafCategory = (n: DarazCategoryNode): boolean => n.leaf === true || categoryChildren(n).length === 0;

let categoryTreeCache: DarazCategoryNode[] | null = null;

async function getCategoryTree(): Promise<DarazCategoryNode[]> {
  if (categoryTreeCache) return categoryTreeCache;
  const accessToken = await getValidAccessToken();
  const tree = await darazGet<{ data?: DarazCategoryNode[] }>(
    "/category/tree/get",
    {},
    accessToken,
    "category/tree/get"
  );
  categoryTreeCache = tree.data ?? [];
  return categoryTreeCache;
}

/** All publishable (leaf) Daraz categories as a flat list with full path labels. */
export async function getDarazCategories(): Promise<{ id: number; label: string }[]> {
  const tree = await getCategoryTree();
  const out: { id: number; label: string }[] = [];
  const walk = (nodes: DarazCategoryNode[], path: string[]) => {
    for (const n of nodes) {
      const label = (n.name_en ?? n.name ?? String(n.category_id)) as string;
      if (isLeafCategory(n)) out.push({ id: n.category_id, label: [...path, label].join(" > ") });
      else walk(categoryChildren(n), [...path, label]);
    }
  };
  walk(tree, []);
  return out;
}

/** Fetch a category name by id from the category tree. */
export async function getDarazCategoryName(categoryId: number): Promise<string | null> {
  try {
    const tree = await getCategoryTree();
    const walk = (nodes: DarazCategoryNode[]): string | null => {
      for (const n of nodes) {
        if (n.category_id === categoryId) return (n.name_en ?? n.name) as string | null;
        const child = walk(categoryChildren(n));
        if (child) return child;
      }
      return null;
    };
    return walk(tree);
  } catch {
    return null;
  }
}

export async function fetchAllDarazProducts(
  filter = "all",
  onProgress?: (p: FetchProgress) => void
): Promise<{ ids: string[]; pages: number; products: Record<string, DarazProductSummary> }> {
  const accessToken = await getValidAccessToken();
  const ids = new Set<string>();
  const products: Record<string, DarazProductSummary> = {};
  const limit = 50;

  const fetchPage = async (offset: number, pageNum: number) => {
    const page = await darazGet<{ code?: string; message?: string; data?: { total_products?: number; products?: DarazRawProduct[] } }>(
      "/products/get",
      { filter, limit: String(limit), offset: String(offset), options: "1" },
      accessToken,
      `products/get page ${pageNum} (offset=${offset})`
    );
    if (page.code && page.message) {
      throw new Error(`Daraz /products/get error ${page.code}: ${page.message}`);
    }
    return page.data ?? {};
  };

  // Page 1 first and alone — it's the only way to learn total_products, and
  // an empty/short page 1 means there's nothing else to fetch.
  const first = await fetchPage(0, 1);
  let pages = 1;
  const applyPage = (raw: DarazRawProduct[]) => {
    for (const p of raw) {
      const s = summarizeProduct(p);
      ids.add(s.item_id);
      products[s.item_id] = s;
    }
  };
  applyPage(first.products ?? []);
  const total = first.total_products != null ? Number(first.total_products) : null;
  if (total != null) console.log(`[Daraz] total_products=${total} → ${Math.ceil(total / limit)} request(s) planned`);
  onProgress?.({ page: pages, total, fetched: ids.size });

  const remainingPages = total != null ? Math.max(0, Math.ceil(total / limit) - 1) : 0;
  if (remainingPages > 0) {
    const pageNumbers = Array.from({ length: remainingPages }, (_, i) => i + 2);
    await mapWithConcurrency(pageNumbers, CATALOG_PAGE_CONCURRENCY, async (pageNum) => {
      const data = await fetchPage((pageNum - 1) * limit, pageNum);
      applyPage(data.products ?? []);
      pages++;
      onProgress?.({ page: pages, total, fetched: ids.size });
    });
  } else if (total == null) {
    // No total on page 1 (rare) — fall back to sequential walking, same as before.
    let raw = first.products ?? [];
    while (raw.length === limit && pages < 400) {
      const data = await fetchPage(pages * limit, pages + 1);
      pages++;
      raw = data.products ?? [];
      applyPage(raw);
      onProgress?.({ page: pages, total: null, fetched: ids.size });
    }
  }

  return { ids: Array.from(ids), pages, products };
}

type TokenRow = {
  seller_name: string | null;
  access_token: string;
  refresh_token: string;
  access_expires_at: string;
  refresh_expires_at: string | null;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  account_id?: string;
  code?: string;
  message?: string;
};

export async function createTokenFromCode(code: string) {
  const data = await darazGet<TokenResponse>("/auth/token/create", { code });
  if (!data.access_token) {
    throw new Error(data.message ?? "token/create returned no access_token");
  }
  await persistTokens(data);
  return data;
}

async function persistTokens(t: TokenResponse & { account_id?: string }) {
  const admin = createAdminClient();
  const accessExpiresIn = t.expires_in ?? 7 * 24 * 3600;
  const row = {
    account_id: t.account_id ?? null,
    access_token: t.access_token!,
    refresh_token: t.refresh_token!,
    access_expires_at: new Date(Date.now() + accessExpiresIn * 1000).toISOString(),
    refresh_expires_at:
      t.refresh_expires_in && t.refresh_expires_in > 0
        ? new Date(Date.now() + t.refresh_expires_in * 1000).toISOString()
        : null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("daraz_tokens").upsert(row);
  if (error) throw error;
}

export async function getValidAccessToken(): Promise<string> {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("daraz_tokens")
    .select("*")
    .limit(1)
    .maybeSingle<TokenRow>();
  if (error) throw error;
  if (!row) throw new Error("No Daraz authorization yet — visit /api/daraz/authorize");

  if (Date.now() < new Date(row.access_expires_at).getTime() - 10 * 60 * 1000) {
    return row.access_token;
  }
  if (row.refresh_expires_at && Date.now() >= new Date(row.refresh_expires_at).getTime()) {
    throw new Error("Daraz refresh token expired — re-authorize at /api/daraz/authorize");
  }

  const refreshed = await darazGet<TokenResponse>("/auth/token/refresh", { refresh_token: row.refresh_token });
  if (!refreshed.access_token) {
    throw new Error(refreshed.message ?? "/auth/token/refresh failed");
  }
  await persistTokens(refreshed);
  return refreshed.access_token;
}
