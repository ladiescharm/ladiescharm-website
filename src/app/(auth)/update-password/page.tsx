"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";

export default function UpdatePasswordPage() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [checking, setChecking] = useState(true);
  const [noSession, setNoSession] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) setNoSession(true);
      setChecking(false);
    });
  }, [supabase]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setError(error.message);
        return;
      }
      await supabase.auth.signOut();
      toast.success("Password updated. Please sign in.");
      // Return to the page the user was on before starting the reset flow.
      const redirectTo = searchParams.get("redirect");
      router.push(
        `/login${redirectTo && redirectTo !== "/" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`
      );
      router.refresh();
    });
  };

  if (checking) return null;

  if (noSession) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-charcoal">
          Reset link invalid
        </h1>
        <p className="text-sm text-muted-foreground">
          This link is invalid or has expired.
        </p>
        <Link
          href="/forgot-password"
          className="block text-sm underline hover:text-rose-petal"
        >
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-charcoal">
          Set a new password
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Choose a new password for your account
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-petal/20 bg-blush/20 p-3 text-sm text-charcoal">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            disabled={isPending}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={6}
            disabled={isPending}
          />
        </div>

        <ShimmerButton className="w-full gap-2" type="submit" disabled={isPending}>
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <KeyRound className="w-4 h-4" />
          )}
          Update password
        </ShimmerButton>
      </form>
    </div>
  );
}