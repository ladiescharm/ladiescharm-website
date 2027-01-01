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
 * Anonymous sessions matter on product pages for guest review eligibility.
 * Public catalog pages have no guest-specific server data. Their cart and
 * wishlist providers already react to the sign-in independently.
 */
export function SupabaseAuthListener() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user.is_anonymous) {
        const path = window.location.pathname;
        if (path === "/" || path === "/shop" || path.startsWith("/category/")) return;
      }
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        router.refresh();
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  return null;
}
