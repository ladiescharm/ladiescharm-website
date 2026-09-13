import { createAdminClient } from "@/utils/supabase/admin";

export const GRAPH_API = "https://graph.facebook.com/v26.0";

/** Valid OAuth callback must be registered in the Meta app dashboard. */
const baseUrl = () =>
  process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://ladiescharm.com";

export function isInstagramConfigured() {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

type GraphTokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: { message?: string };
};

type GraphAccountsResponse = {
  data?: { instagram_business_account?: { id?: string; username?: string } }[];
  error?: { message?: string };
};

interface TokenRow {
  id: number;
  access_token: string;
  ig_user_id: string | null;
  ig_username: string | null;
  access_expires_at: string | null;
  updated_at: string;
}

export function buildAuthorizeUrl(): string {
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID!,
    redirect_uri: `${baseUrl()}/api/instagram/callback`,
    scope: "instagram_basic,instagram_content_publish,pages_read_engagement",
    response_type: "code",
  });
  return `https://www.facebook.com/v26.0/dialog/oauth?${params.toString()}`;
}

/** OAuth callback steps: exchange code → extend to long-lived → find the
 * linked Instagram business account → persist. */
export async function createTokenFromCode(code: string) {
  const appSecret = process.env.META_APP_SECRET!;
  const redirectUri = `${baseUrl()}/api/instagram/callback`;

  const short = (await fetchGraph(
    `/oauth/access_token?client_id=${process.env.META_APP_ID}&client_secret=${appSecret}&redirect_uri=${redirectUri}&code=${code}`
  )) as GraphTokenResponse;
  if (!short.access_token) throw new Error(short.error?.message ?? "failed to exchange code");

  const long = (await fetchGraph(
    `/oauth/access_token?grant_type=fb_exchange_token&client_id=${process.env.META_APP_ID}&client_secret=${appSecret}&fb_exchange_token=${short.access_token}`
  )) as GraphTokenResponse;
  if (!long.access_token) throw new Error(long.error?.message ?? "failed to extend token");
  const accessToken = long.access_token;
  const expiresIn = Number(long.expires_in ?? 0);

  const accounts = (await fetchGraph(
    `/me/accounts?fields=instagram_business_account${encodeURIComponent("{id,username}")}&access_token=${accessToken}`
  )) as GraphAccountsResponse;
  if (accounts.error?.message) throw new Error(`failed to list Pages: ${accounts.error.message}`);
  const igAccounts = (accounts.data ?? [])
    .map((p) => p.instagram_business_account)
    .filter((a): a is { id: string; username?: string } => Boolean(a?.id));;

  const ig = igAccounts[0] ?? { id: null, username: null };
  if (!ig.id) {
    throw new Error(
      "No Instagram Business account is linked to your Facebook Pages. Connect one at instagram.com → Settings → Account → Linked Accounts, then re-authorize."
    );
  }

  const row: Partial<TokenRow> = {
    access_token: accessToken,
    ig_user_id: ig.id,
    ig_username: ig.username ?? null,
    access_expires_at: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const admin = createAdminClient();
  const { error } = await admin.from("instagram_tokens").upsert(row, { onConflict: "id" });
  if (error) throw error;

  return row;
}

/** Returns the stored IG token + account, throwing if missing or expired so
 * callers can prompt the user to re-authorize. */
export async function getInstagramAccessToken(): Promise<{ accessToken: string; igUserId: string }> {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("instagram_tokens")
    .select("access_token, ig_user_id, access_expires_at")
    .limit(1)
    .maybeSingle<Pick<TokenRow, "access_token" | "ig_user_id" | "access_expires_at">>();
  if (error) throw error;
  if (!row?.access_token || !row.ig_user_id) {
    throw new Error("Not authorized on Instagram yet — authorize it in Settings → Integrations.");
  }
  if (row.access_expires_at && Date.now() >= new Date(row.access_expires_at).getTime()) {
    throw new Error("The Instagram token has expired — re-authorize in Settings → Integrations.");
  }
  return { accessToken: row.access_token, igUserId: row.ig_user_id };
}

export async function getInstagramStatus(): Promise<{
  connected: boolean;
  igUsername: string | null;
}> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("instagram_tokens")
      .select("ig_username")
      .limit(1)
      .maybeSingle<{ ig_username: string | null }>();
    return { connected: Boolean(data?.ig_username ?? data), igUsername: data?.ig_username ?? null };
  } catch {
    return { connected: false, igUsername: null };
  }
}

async function fetchGraph(path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${GRAPH_API}${path}`);
  return res.json();
}