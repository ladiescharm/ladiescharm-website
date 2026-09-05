import { type NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

/**
 * Refreshes the Supabase auth session cookie on every navigation — without
 * this, /admin (and any other authenticated route) works in local dev but
 * silently loses the session in production once a user's access token
 * expires (~1hr TTL) and nothing renews it.
 *
 * Renamed from middleware.ts → proxy.ts for Next.js 16 (the "middleware"
 * file convention is deprecated in favor of "proxy"; see
 * https://nextjs.org/docs/messages/middleware-to-proxy). Logic is
 * unchanged — this only ever did edge-appropriate work (reading/writing a
 * cookie), so no migration to a Data Access Layer was needed here.
 */
export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (route handlers authenticate themselves via their own
     *   cookie-based Supabase client — middleware was duplicating that
     *   auth and adding tens of seconds to admin API calls)
     * - webhook (inbound courier/payment webhooks are auth-less and
     *   shouldn't pay for a Supabase getUser() round-trip on every hit)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt
     * - image/font/asset file extensions
     */
    "/((?!api|webhook|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)",
  ],
};
