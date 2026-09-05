"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { subscribeToAudience } from "@/lib/email/client";

// Base URL for auth redirects (email confirmations, Google OAuth). Prefer the
// env var when set; otherwise derive it from the current request's host, which
// is ladiescharm.com behind Vercel's proxy and localhost:3000 in dev — so the
// email link is correct on the first deploy without any env configuration.
async function getBaseUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : "http://localhost:3000";
}

// Email/password sign-in is performed client-side (see login/page.tsx),
// not via a server action here. Reason: CartProvider/WishlistProvider only
// react to auth changes via `supabase.auth.onAuthStateChange` on the
// *browser* Supabase client — a sign-in performed by a separate server-side
// client (as this action used to do) never fires that listener, so cart/
// wishlist stayed stale until a hard refresh, and relying on a server
// action's redirect() to refresh the RootLayout's cached `user` prop for
// Header's avatar proved unreliable too (Next's router cache can still
// serve the previously rendered layout across that soft navigation). The
// client calls router.refresh() itself after a successful sign-in, which
// is the documented, reliable way to force fresh Server Component output.

export async function signup(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const name = formData.get("name") as string;
  const redirectTo = (formData.get("redirectTo") as string) || "/";
  const baseUrl = await getBaseUrl();

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  // Confirmation-redirect target: passed straight through to /auth/callback's
  // `next` param, then on to /login?redirect=. Referral callers (/ ?r=c) pass
  // redirectTo=/r=c, which flows: emailRedirectTo → hosted verify appends the
  // PKCE `code` → /auth/callback (already allowlisted for Google) → callback
  // redirects to /login?redirect=/r=c => after signing in they land back on
  // the referral popup.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${baseUrl}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      data: {
        full_name: name,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // New customers join the same Resend segment as the Footer newsletter
  // form, so they can receive newsletter Broadcasts later. Never throws
  // (see subscribeToAudience's docstring) — a failed subscribe never blocks
  // account creation.
  await subscribeToAudience({ email, firstName: name });

  // New accounts should never be auto-logged-in — they need to confirm
  // their email and sign in explicitly. Only sign out if signUp() actually
  // opened a session, i.e. email confirmation is disabled in Supabase.
  // Calling signOut() unconditionally is a trap: internally it always wipes
  // the `sb-...-code-verifier` cookie that signUp() just wrote (regardless
  // of whether a session existed), and that cookie is exactly what
  // /auth/callback needs later to complete exchangeCodeForSession() when
  // the user clicks the confirmation link. With confirmations enabled (our
  // normal case), signOut() here silently breaks every confirmation email
  // before it's ever clicked.
  if (data.session) {
    await supabase.auth.signOut();
  }

  redirect(`/login?message=confirm-email&redirect=${encodeURIComponent(redirectTo)}`);
}

export async function signInWithGoogle(redirectTo?: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  // We need to pass the base URL so Supabase knows where to redirect
  const baseUrl = await getBaseUrl();
  const callbackUrl = new URL('/auth/callback', baseUrl);

  if (redirectTo) {
    callbackUrl.searchParams.set('next', redirectTo);
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.url) {
    redirect(data.url);
  }
}

export async function logout(returnTo?: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  await supabase.auth.signOut();
  const target = returnTo && returnTo !== "/" ? returnTo : "/";
  // Without this, Next's router cache can keep serving the previously
  // rendered RootLayout (with the signed-in user's Header/avatar/email)
  // for a while after sign-out, since navigating to "/" alone doesn't
  // guarantee the layout segment's data gets refetched.
  revalidatePath("/", "layout");
  redirect(target);
}