import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { subscribeToAudience } from '@/lib/email/client';
import { UPDATE_PASSWORD_PATH } from '@/utils/supabase/constants';

// Brand-new accounts get created_at === last_sign_in_at (to the second);
// on every later login only last_sign_in_at moves. A few seconds of slack
// covers request latency without ever mistaking a returning login for a
// new signup.
const NEW_SIGNUP_WINDOW_MS = 10_000;

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // if "next" is in param, use it as the redirect URL
  const next = searchParams.get('next') ?? '/';

  if (code) {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const user = data.user;

      // Google/OAuth callbacks always carry a `next` param and land here for
      // both new signups and later logins. Email/password confirmations also
      // land here with a PKCE `code`, but with no provider callback context —
      // only ever once, right after the user clicks the confirm-email link.
      // Supabase sets `provider` to `email` for those accounts (vs `google`
      // etc. for OAuth) — check for that explicitly rather than assuming
      // "anything that isn't google", which would silently misclassify a
      // future OAuth provider (Apple, Facebook, ...) as an email confirmation.
      const provider = user?.app_metadata?.provider;
      const isEmailConfirmation = provider === 'email';

      // Password-reset recovery links land here too (provider is also
      // `email`), but must NOT be treated as signup confirmations. Signup
      // only ever passes a user-chosen `next` (e.g. `/` or `/r=c`), while
      // the reset link is always `?next=${UPDATE_PASSWORD_PATH}` — set in
      // forgot-password/page.tsx — that match is the signal. Shared as a
      // constant so the two call sites can't silently drift apart.
      const isPasswordReset = next.split("?")[0] === UPDATE_PASSWORD_PATH;

      // Google sign-in (and any other OAuth provider) lands here for both
      // first-time signup and every later login, unlike the email/password
      // signup() action which only ever runs once — so, unlike that action,
      // we have to actively check "is this actually a new account?" before
      // subscribing, or every login would re-fire the Resend call. Skipped
      // entirely for email confirmations: signup() already subscribed them
      // directly, and re-checking here risked a double subscribe for anyone
      // (or any email-scanning bot) confirming within the new-signup window.
      if (!isEmailConfirmation && user?.email && user.created_at && user.last_sign_in_at) {
        const isNewSignup =
          Math.abs(new Date(user.last_sign_in_at).getTime() - new Date(user.created_at).getTime()) <
          NEW_SIGNUP_WINDOW_MS;
        if (isNewSignup) {
          const firstName =
            (user.user_metadata?.full_name as string | undefined) ||
            (user.user_metadata?.name as string | undefined);
          await subscribeToAudience({ email: user.email, firstName });
        }
      }

      // `origin` (derived from request.url) is not trustworthy behind a
      // reverse proxy / load balancer — in production it can resolve to an
      // internal host (e.g. localhost:3000) instead of the public domain.
      // x-forwarded-host carries the domain the browser actually requested,
      // so prefer that whenever we're not running locally.
      const forwardedHost = request.headers.get('x-forwarded-host');
      const isLocalEnv = process.env.NODE_ENV === 'development';

      const base = isLocalEnv
        ? origin
        : forwardedHost
          ? `https://${forwardedHost}`
          : origin;

      if (isEmailConfirmation && !isPasswordReset) {
        // Sign the just-confirmed user out and send them to /login to show
        // "Email confirmed!" + sign in, keeping the ?r=c referral as the
        // post-login redirect. The sign-out is required because
        // exchangeCodeForSession() above already opened a session — /login
        // auto-redirects signed-in users away before they could ever see
        // the banner.
        await supabase.auth.signOut();
        const loginUrl = new URL('/login', base);
        loginUrl.searchParams.set('message', 'email-confirmed');
        if (next && next !== '/') loginUrl.searchParams.set('redirect', next);
        return NextResponse.redirect(loginUrl.toString());
      }

      if (isLocalEnv) {
        // No load balancer locally — origin is already correct.
        return NextResponse.redirect(`${origin}${next}`);
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`);
      } else {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  // return the user to an error page with instructions
  return NextResponse.redirect(`${origin}/login?error=Could not authenticate`);
}
