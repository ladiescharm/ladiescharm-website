"use client";

import { forwardRef, useId, useTransition, type ButtonHTMLAttributes } from "react";
import { createClient } from "@/utils/supabase/client";
import { logout } from "@/app/(auth)/actions";
import { useNavigationProgress } from "@/components/layout/NavigationProgress";

/**
 * Every logout entry point (Header desktop/mobile, admin sidebar, profile
 * sidebar) should render through this component instead of calling the
 * `logout` server action directly.
 *
 * Why: CartProvider and WishlistProvider clear their in-memory state (and,
 * for the cart, re-establish a fresh anonymous session) only inside a
 * `supabase.auth.onAuthStateChange` listener registered on the *browser*
 * Supabase client. That event only fires for the client instance that
 * actually performs the sign-out. The `logout` server action signs out a
 * separate, server-side client — it clears cookies and redirects just fine,
 * but it can't trigger the browser client's listener, so anything that
 * depends on that event (today: cart + wishlist) is left showing the
 * previous user's stale data after logout.
 *
 * Signing out here, on the browser client, first — before the server
 * action — is what actually fixes that at the root: it fires SIGNED_OUT
 * locally for every current and future listener, not just cart.
 *
 * Forwards ref/props (via ButtonHTMLAttributes) so it's safe to use as the
 * child of a Radix `asChild` slot (e.g. DropdownMenuItem), which needs to
 * merge its own onClick/keyboard/ref handling onto whatever it wraps.
 */
export const LogoutButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement>
>(function LogoutButton({ onClick, disabled, className, ...props }, ref) {
  const [isPending, startTransition] = useTransition();
  const id = useId();
  useNavigationProgress(id, isPending);

  const handleClick: React.MouseEventHandler<HTMLButtonElement> = (e) => {
    // Preserve whatever onClick a wrapping asChild parent (e.g. Radix's
    // DropdownMenuItem, to close the menu) injected here.
    onClick?.(e);

    startTransition(async () => {
      const supabase = createClient();
      await supabase.auth.signOut();

      // Still clears cookies server-side (harmless/idempotent if the
      // browser client already synced them), revalidates the root layout
      // so Header's server-fetched `user` prop isn't served stale from the
      // router cache, and redirects home.
      await logout();
    });
  };

  return (
    <button
      ref={ref}
      type="button"
      onClick={handleClick}
      disabled={disabled || isPending}
      className={`disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
      {...props}
    />
  );
});
