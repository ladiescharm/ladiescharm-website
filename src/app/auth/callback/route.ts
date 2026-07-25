import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { subscribeToAudience } from '@/lib/email/client';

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
      // Google sign-in (and any other OAuth provider) lands here for both
      // first-time signup and every later login, unlike the email/password
      // signup() action which only ever runs once — so, unlike that action,
      // we have to actively check "is this actually a new account?" before
      // subscribing, or every login would re-fire the Resend call.
      const user = data.user;
      if (user?.email && user.created_at && user.last_sign_in_at) {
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
