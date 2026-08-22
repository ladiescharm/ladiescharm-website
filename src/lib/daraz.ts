import { createAdminClient } from "@/utils/supabase/admin";

/**
 * Daraz Open Platform client (PK endpoint) — signing, OAuth token
 * exchange/refresh, and a signed GET helper.
 *
 * Docs: https://open.daraz.com — signature = uppercase HMAC-SHA256 over
 * (apiPath + sorted "keyvalue" concatenation of all params except `sign`),
 * keyed with the app secret.
 */

const DARAZ_API_BASE = "https://api.daraz.pk/rest";

const APP_KEY = process.env.DARAZ_APP_KEY;
const APP_SECRET = process.env.DARAZ_APP_SECRET;

export function isDarazConfigured(): boolean {
  return Boolean(APP_KEY && APP_SECRET);
}

async function sign(apiPath: string, params: Record<string, string>): Promise<string> {
  if (!APP_KEY || !APP_SECRET) throw new Error("DARAZ_APP_KEY/DARAZ_APP_SECRET not configured");
  const sorted = Object.entries(params)
    .filter(([k]) => k !== "sign")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const concat = sorted.map(([k, v]) => `${k}${v}`).join("");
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

/** Signed GET against the Daraz REST API. Returns parsed JSON. */
export async function darazGet<T = unknown>(
  apiPath: string,
  businessParams: Record<string, string> = {},
  accessToken?: string
): Promise<T> {
  const params: Record<string, string> = {
    app_key: APP_KEY!,
    timestamp: String(Date.now()),
    sign_method: "sha256",
    ...businessParams,
    ...(accessToken ? { access_token: accessToken } : {}),
  };
  const signValue = await sign(apiPath, params);
  const qs = new URLSearchParams({ ...params, sign: signValue });
  const res = await fetch(`${DARAZ_API_BASE}${apiPath}?${qs.toString()}`, {
    cache: "no-store",
  });
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// Tokens (stored in the `daraz_tokens` Supabase table)
// ---------------------------------------------------------------------------

type TokenRow = {
  seller_name: string | null;
  access_token: string;
  refresh_token: string;
  access_expires_at: string;
  refresh_expires_at: string | null;
};

/** Exchange an OAuth code (from /api/daraz/callback) for access/refresh tokens. */
export async function createTokenFromCode(code: string) {
  const data = await darazGet<{
    access_token: string;
    refresh_token: string;
    expires_in?: number;
    refresh_expires_in?: number;
    account_id?: string;
    country?: string;
    code?: string;
    message?: string;
  }>("/auth/token/create", { code });

  if (!data.access_token) {
    throw new Error(data.message ?? "token/create returned no access_token");
  }

  await persistTokens({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    refresh_expires_in: data.refresh_expires_in,
    account_id: data.account_id,
  });
  return data;
}

async function persistTokens(t: {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  refresh_expires_in?: number;
  account_id?: string;
}) {
  const admin = createAdminClient();
  // Daraz access tokens last ~7d; refresh tokens much longer. Store absolute
  // expiry instants so getValidAccessToken can decide when to refresh.
  const accessExpiresIn = t.expires_in ?? 7 * 24 * 3600;
  const row = {
    account_id: t.account_id ?? null,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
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

/**
 * Access token for API calls — transparently refreshes via
 * /auth/token/refresh when within 10 minutes of expiry.
 */
export async function getValidAccessToken(): Promise<string> {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("daraz_tokens")
    .select("*")
    .limit(1)
    .maybeSingle<TokenRow>();
  if (error) throw error;
  if (!row) throw new Error("No Daraz authorization yet — visit /api/daraz/authorize");

  const expiresAt = new Date(row.access_expires_at).getTime();
  if (Date.now() < expiresAt - 10 * 60 * 1000) return row.access_token;

  if (row.refresh_expires_at && Date.now() >= new Date(row.refresh_expires_at).getTime()) {
    throw new Error("Daraz refresh token expired — re-authorize at /api/daraz/authorize");
  }

  const refreshed = await darazGet<{
    access_token: string;
    refresh_token: string;
    expires_in?: number;
    refresh_expires_in?: number;
    code?: string;
    message?: string;
  }>("/auth/token/refresh", { refresh_token: row.refresh_token });

  if (!refreshed.access_token) {
    throw new Error(refreshed.message ?? "/auth/token/refresh failed");
  }
  await persistTokens({
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    expires_in: refreshed.expires_in,
    refresh_expires_in: refreshed.refresh_expires_in,
  });
  return refreshed.access_token;
}
