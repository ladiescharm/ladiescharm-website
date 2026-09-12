import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { buildAuthorizeUrl, isInstagramConfigured } from "@/lib/instagram";

/**
 * Kicks off the Instagram (Meta) OAuth flow (admin only). Redirects to
 * Facebook's consent dialog, which lands on /api/instagram/callback.
 * redirect_uri must be registered as a Valid OAuth Redirect URI on the Meta
 * app (https://ladiescharm.com/api/instagram/callback).
 */
export async function GET() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isInstagramConfigured()) {
    return NextResponse.json({ error: "META_APP_ID/META_APP_SECRET not configured" }, { status: 500 });
  }

  return NextResponse.redirect(buildAuthorizeUrl());
}