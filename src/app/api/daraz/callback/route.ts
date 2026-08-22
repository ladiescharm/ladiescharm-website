import { NextRequest, NextResponse } from "next/server";
import { createTokenFromCode, isDarazConfigured } from "@/lib/daraz";

const baseUrl =
  process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://ladiescharm.com";

/**
 * Daraz OAuth callback — must exactly match the Callback URL registered on
 * the Daraz Open Platform app (https://ladiescharm.com/api/daraz/callback).
 *
 * Daraz redirects here with ?code=... after the seller authorizes (code is
 * single-use, expires in 30 min). We exchange it for access/refresh tokens,
 * persist them in the `daraz_tokens` table, then bounce back to admin
 * settings. Future API calls go through getValidAccessToken() which
 * auto-refreshes.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");

  if (error) {
    console.error("[Daraz Callback] Authorization failed:", error);
    return NextResponse.redirect(`${baseUrl}/admin/settings?daraz=denied`);
  }
  if (!code) {
    return NextResponse.redirect(`${baseUrl}/admin/settings?daraz=missing_code`);
  }
  if (!isDarazConfigured()) {
    return NextResponse.redirect(`${baseUrl}/admin/settings?daraz=not_configured`);
  }

  try {
    await createTokenFromCode(code);
    return NextResponse.redirect(`${baseUrl}/admin/settings?daraz=connected`);
  } catch (err) {
    console.error("[Daraz Callback] Token exchange failed:", err);
    const reason = err instanceof Error ? encodeURIComponent(err.message) : "unknown";
    return NextResponse.redirect(`${baseUrl}/admin/settings?daraz=error&reason=${reason}`);
  }
}
