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
