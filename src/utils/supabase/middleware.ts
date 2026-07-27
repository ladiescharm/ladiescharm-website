import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Called from the root middleware.ts on every matched request. This is what
 * actually keeps sessions alive in production: it calls supabase.auth.getUser(),
 * which transparently refreshes an expiring/expired access token using the
 * refresh token and re-issues the auth cookies on the response. Server
 * Components can read cookies but can't write them, so without this running
 * on every request, a session's access token (short-lived, ~1hr) is never
 * refreshed and users — including admins — get silently signed out once it
 * expires, which is why /admin can look "inaccessible" in production while
 * a fresh local dev session (or one that hasn't hit the TTL yet) looks fine.
 */
export const updateSession = async (request: NextRequest) => {
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    },
  );

  // Do not remove — this is the call that actually triggers the token
  // refresh (and, via setAll above, writes the refreshed cookies onto the
  // response the browser receives). Without it, this whole file is inert.
  await supabase.auth.getUser();

  return supabaseResponse;
};
