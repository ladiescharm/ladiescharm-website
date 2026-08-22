import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { isDarazConfigured } from "@/lib/daraz";

const baseUrl =
  process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://ladiescharm.com";

/**
 * Kicks off the Daraz seller-authorization flow (admin only). Redirects the
 * admin to Daraz's consent page, which then lands on /api/daraz/callback
 * with a one-time code. redirect_uri must exactly match the Callback URL
 * registered on the Daraz Open Platform app console.
 */
export async function GET() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isDarazConfigured()) {
    return NextResponse.json(
      { error: "DARAZ_APP_KEY/DARAZ_APP_SECRET not configured" },
      { status: 500 }
    );
  }

  const params = new URLSearchParams({
    response_type: "code",
    force_auth: "true",
    client_id: process.env.DARAZ_APP_KEY!,
    redirect_uri: `${baseUrl}/api/daraz/callback`,
  });
  return NextResponse.redirect(`https://api.daraz.pk/oauth/authorize?${params.toString()}`);
}
