"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/**
 * Reads ?error / ?error_description from the URL (set by Supabase OAuth redirects),
 * shows a toast, strips the params, and redirects to /login.
 */
export function AuthErrorHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    if (!error) return;

    const message =
      errorDescription
        ? decodeURIComponent(errorDescription.replace(/\+/g, " "))
        : "Sign-in failed. Please try again.";

    toast.error("Sign-in Error", { description: message });

    // Redirect to login after a short delay so the toast is visible
    const timer = setTimeout(() => {
      router.replace("/login");
    }, 1500);

    return () => clearTimeout(timer);
  }, [searchParams, router]);

  return null;
}
