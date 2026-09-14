import { createAdminClient } from "@/utils/supabase/admin";

export type ServiceStatus = { connected: boolean; detail: string | null };

export type IntegrationStatuses = {
  supabase: ServiceStatus;
  daraz: ServiceStatus;
  instagram: ServiceStatus;
  postex: ServiceStatus;
  email: ServiceStatus;
  payments: ServiceStatus;
  whatsapp: ServiceStatus;
  gemini: ServiceStatus;
  imagekit: ServiceStatus;
  config: EnvConfigStatuses;
};

export type EnvConfigKey =
  | "admin_emails"
  | "admin_numbers"
  | "order_emails"
  | "feedback_emails"
  | "site_url"
  | "whatsapp_number"
  | "postex_pickup"
  | "resend_audience"
  | "whatsapp_webhook";

export type EnvConfigStatuses = Record<EnvConfigKey, ServiceStatus>;

const TIMEOUT_MS = 10_000;

const ping = (input: string, init?: RequestInit) =>
  fetch(input, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS), ...init });

const msg = (err: unknown) => (err instanceof Error ? err.message : "unreachable");
const isOk = (res: Response) => res.ok;

async function checkSupabase(): Promise<ServiceStatus> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return { connected: false, detail: "Supabase env vars missing" };
  }
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("products").select("id", { count: "exact", head: true });
    if (error) return { connected: false, detail: error.message };
    return { connected: true, detail: "read query OK" };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkDaraz(): Promise<ServiceStatus> {
  if (!process.env.DARAZ_APP_KEY || !process.env.DARAZ_APP_SECRET) {
    return { connected: false, detail: "DARAZ_APP_KEY/SECRET missing" };
  }
  try {
    const { getValidAccessToken, darazGet } = await import("@/lib/daraz");
    const accessToken = await getValidAccessToken();
    const res = await darazGet<{ code?: string; message?: string }>(
      "/products/get",
      { filter: "all", limit: "1", offset: "0" },
      accessToken,
      "health check"
    );
    if (res.code && res.code !== "0") {
      return { connected: false, detail: `API error ${res.code}: ${res.message ?? ""}` };
    }
    return { connected: true, detail: "token valid" };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkInstagram(): Promise<ServiceStatus> {
  if (!process.env.META_APP_ID || !process.env.META_APP_SECRET) {
    return { connected: false, detail: "META_APP_ID/SECRET missing" };
  }
  try {
    const { getInstagramAccessToken, GRAPH_API } = await import("@/lib/instagram");
    const { accessToken, igUserId } = await getInstagramAccessToken();
    const res = await ping(`${GRAPH_API}/${encodeURIComponent(igUserId)}?fields=id,username&access_token=${encodeURIComponent(accessToken)}`);
    const data = (await res.json().catch(() => null)) as { error?: { message?: string }; username?: string } | null;
    if (!isOk(res) || data?.error) {
      return { connected: false, detail: data?.error?.message ?? `Graph API error (${res.status})` };
    }
    return { connected: true, detail: data?.username || igUserId };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkPostEx(): Promise<ServiceStatus> {
  const token = process.env.POSTEX_API_TOKEN;
  if (!token) return { connected: false, detail: "POSTEX_API_TOKEN missing" };
  try {
    const res = await ping("https://api.postex.pk/services/integration/api/order/v2/get-operational-city", {
      headers: { token },
    });
    const data = (await res.json().catch(() => null)) as { dist?: unknown[] } | null;
    if (!isOk(res) || !Array.isArray(data?.dist)) {
      return { connected: false, detail: `API error (${res.status})` };
    }
    return { connected: true, detail: `${data.dist.length} operational cities` };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkEmail(): Promise<ServiceStatus> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { connected: false, detail: "RESEND_API_KEY missing" };
  try {
    const res = await ping("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!isOk(res)) return { connected: false, detail: `API error (${res.status})` };
    const data = (await res.json().catch(() => null)) as { data?: unknown[] } | null;
    return { connected: true, detail: `${(data?.data ?? []).length} domains` };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkPayments(): Promise<ServiceStatus> {
  const env = process.env.RG_ENVIRONMENT || "TEST";
  const isTest = env === "TEST";
  const clientId = isTest ? "client" : process.env.RG_MERCHANT_ID;
  const clientSecret = isTest ? "secret" : process.env.RG_CLIENT_SECRET;
  if (!clientId || !clientSecret) return { connected: false, detail: "RG_MERCHANT_ID/CLIENT_SECRET missing" };
  try {
    const creds = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const res = await ping("https://secure.rapid-gateway.com/oauth2/token", {
      method: "POST",
      headers: { Authorization: `Basic ${creds}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    if (!isOk(res)) return { connected: false, detail: `Token error (${res.status})` };
    const data = (await res.json().catch(() => null)) as { access_token?: string } | null;
    if (!data?.access_token) return { connected: false, detail: "No access token returned" };
    return { connected: true, detail: isTest ? "sandbox (RG_ENVIRONMENT=TEST)" : "production" };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkWhatsApp(): Promise<ServiceStatus> {
  const apiUrl = process.env.WHATSAPP_API_URL;
  const deviceId = process.env.WHATSAPP_DEVICE_ID;
  const user = process.env.WHATSAPP_API_USER;
  const pass = process.env.WHATSAPP_API_PASS;
  if (!apiUrl || !deviceId || !user || !pass) {
    return { connected: false, detail: "WHATSAPP_* env vars missing" };
  }
  try {
    const res = await ping(`${new URL(apiUrl).origin}/devices`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`,
        "X-Device-Id": deviceId,
      },
    });
    if (!isOk(res)) return { connected: false, detail: `Bridge error (${res.status})` };
    const data = (await res.json().catch(() => null)) as {
      results?: { id?: string; state?: string; display_name?: string }[];
    } | null;
    const device = data?.results?.find((d) => d.id === deviceId);
    if (device?.state === "logged_in") {
      return { connected: true, detail: device.display_name || "logged in" };
    }
    return { connected: false, detail: device ? `state: ${device.state}` : "device not found" };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

async function checkGemini(): Promise<ServiceStatus> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { connected: false, detail: "GEMINI_API_KEY missing" };
  if (!process.env.GEMINI_API_MODEL) return { connected: false, detail: "GEMINI_API_MODEL missing" };
  try {
    const res = await ping(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (!isOk(res)) return { connected: false, detail: `API error (${res.status})` };
    const data = (await res.json().catch(() => null)) as { models?: unknown[] } | null;
    const models = Array.isArray(data?.models) ? data.models : [];
    if (models.length === 0) return { connected: false, detail: "no models returned" };
    return { connected: true, detail: `${models.length} models available` };
  } catch (err) {
    return { connected: false, detail: msg(err) };
  }
}

function checkImageKit(): ServiceStatus {
  return process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT
    ? { connected: true, detail: "endpoint configured" }
    : { connected: false, detail: "NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT missing" };
}

const envPresence = (value: string | undefined): ServiceStatus =>
  value && value.trim() ? { connected: true, detail: null } : { connected: false, detail: "not set" };

const envRecipients = (value: string | undefined): ServiceStatus => {
  const count = (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean).length;
  return count > 0 ? { connected: true, detail: `${count} configured` } : { connected: false, detail: "not set" };
};

/** Config-only flags for env values that gate admin ops or routing but have no
 * probeable endpoint of their own. No secrets are returned — just set/unset. */
export function checkEnvConfig(): EnvConfigStatuses {
  return {
    admin_emails: envRecipients(process.env.ADMIN_EMAILS),
    admin_numbers: envRecipients(process.env.ADMIN_NUMBERS),
    order_emails: envRecipients(process.env.ORDER_EMAILS),
    feedback_emails: envRecipients(process.env.FEEDBACK_EMAILS),
    site_url: envPresence(process.env.NEXT_PUBLIC_APP_URL),
    whatsapp_number: envPresence(process.env.STORE_NUMBER),
    postex_pickup: envPresence(process.env.POSTEX_PICKUP_ADDRESS_CODE),
    resend_audience: envPresence(process.env.RESEND_AUDIENCE_ID),
    whatsapp_webhook: envPresence(process.env.WHATSAPP_WEBHOOK_SECRET),
  };
}

export type ServiceKey = Exclude<keyof IntegrationStatuses, "config">;

export const SERVICE_CHECKS: Record<ServiceKey, () => Promise<ServiceStatus>> = {
  supabase: checkSupabase,
  daraz: checkDaraz,
  instagram: checkInstagram,
  postex: checkPostEx,
  email: checkEmail,
  payments: checkPayments,
  whatsapp: checkWhatsApp,
  gemini: checkGemini,
  imagekit: async () => checkImageKit(),
};
