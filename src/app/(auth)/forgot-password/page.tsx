"use client";

import { useTransition, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { createClient } from "@/utils/supabase/client";
import { UPDATE_PASSWORD_PATH } from "@/utils/supabase/constants";
import { MailCheck, KeyRound, Loader2 } from "lucide-react";

export default function ForgotPasswordPage() {
  const [isPending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") ?? "/";

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;

    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const baseUrl =
        process.env.NEXT_PUBLIC_BASE_URL ?? window.location.origin;
      // Thread the pre-login page through the reset flow so the user lands
      // right back where they were after signing back in.
      const updatePath =
        redirectTo !== "/"
          ? `${UPDATE_PASSWORD_PATH}?redirect=${encodeURIComponent(redirectTo)}`
          : UPDATE_PASSWORD_PATH;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${baseUrl}/auth/callback?next=${encodeURIComponent(updatePath)}`,
      });
      if (error) {
        setError(error.message);
        return;
      }
      setSent(true);
    });
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Forgot password
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Enter your email and we&apos;ll send you a reset link
        </p>
      </div>

      {sent && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-foreground">
          <MailCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
          <p>
            If an account exists for that email, a password reset link has
            been sent. Please check your inbox.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-primary/20 bg-muted/20 p-3 text-sm text-foreground">
          {error}
        </div>
      )}

      {!sent && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="your@email.com"
              required
              disabled={isPending}
            />
          </div>
          <ShimmerButton className="w-full gap-2" type="submit" disabled={isPending}>
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            Send reset link
          </ShimmerButton>
        </form>
      )}

      <div className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link
          href={`/login${redirectTo !== "/" ? `?redirect=${redirectTo}` : ""}`}
          className="underline hover:text-primary"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}