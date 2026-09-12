import { NextRequest, NextResponse } from "next/server";
import { createTokenFromCode, isInstagramConfigured } from "@/lib/instagram";

const baseUrl = () =>
  process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://ladiescharm.com";

/**
 * Meta OAuth callback — must exactly match the Valid OAuth Redirect URI
 * registered on the Meta app (https://ladiescharm.com/api/instagram/callback).
 *
 * Meta redirects here with ?code=... after the admin authorizes. We exchange
 * it for an access token, extend it to a long-lived token, resolve the linked
 * Instagram business account, persist everything in `instagram_tokens`, then
 * bounce back to admin settings.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");

  if (error) {
    console.error("[Instagram Callback] Authorization failed:", error);
    return NextResponse.redirect(`${baseUrl()}/admin/settings?instagram=denied`);
  }
  if (!code) {
    return NextResponse.redirect(`${baseUrl()}/admin/settings?instagram=missing_code`);
  }
  if (!isInstagramConfigured()) {
    return NextResponse.redirect(`${baseUrl()}/admin/settings?instagram=not_configured`);
  }

  try {
    await createTokenFromCode(code);
    return NextResponse.redirect(`${baseUrl()}/admin/settings?instagram=connected`);
  } catch (err) {
    console.error("[Instagram Callback] Token exchange failed:", err);
    const reason = err instanceof Error ? encodeURIComponent(err.message) : "unknown";
    return NextResponse.redirect(`${baseUrl()}/admin/settings?instagram=error&reason=${reason}`);
  }
}