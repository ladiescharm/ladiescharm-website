"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

/**
 * Mounted once in the root layout. Whenever a *real* (non-anonymous) user
 * signs in or out anywhere in the app, this forces Next to re-render
 * server-fetched data (Header's avatar, the admin link, anything gated in
 * a Server Component) instead of relying on each auth entry point (login
 * page, LogoutButton, a future password-reset/magic-link flow, etc.) to
 * remember to call router.refresh() itself. That per-call-site approach is
 * exactly what let the login and logout paths drift out of sync before —
 * this is the one place that closes the gap for good.
 *
 * Anonymous sign-ins (CartProvider's guest cart session) used to be
 * excluded here too, because nothing in Header/admin gating changes for
 * them. But product-page review gating (`isLoggedIn` / "Log in to write a
 * review", hasDeliveredOrderForProduct) DOES depend on the anonymous
 * session becoming visible to Server Components — a guest who checks out
 * on this browser is allowed to review their delivered order as the same
 * anon user. So an anonymous SIGNED_IN refreshes as well, otherwise the
 * product page would keep showing "Log in to write a review" for the very
 * browser session the purchase happened in.
 */
export function SupabaseAuthListener() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        router.refresh();
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  return null;
}
