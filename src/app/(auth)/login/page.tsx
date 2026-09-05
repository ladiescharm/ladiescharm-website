"use client";

import { useTransition, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/app/(auth)/actions";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { LogIn, Loader2, MailCheck } from "lucide-react";
import { FaGoogle } from "react-icons/fa";

export default function LoginPage() {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [redirectTo, setRedirectTo] = useState<string>("/shop");
  const [confirmEmailNotice, setConfirmEmailNotice] = useState(false);
  const [emailConfirmedNotice, setEmailConfirmedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Already signed in (real account)? Bail out before the form ever renders,
  // so a returning signed-in user hitting /login directly doesn't see a
  // flash of the form before being redirected away.
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user && !data.user.is_anonymous) {
        router.replace("/");
        return;
      }
      setCheckingAuth(false);
    });
  }, [router]);

  useEffect(() => {
    const errorMsg = searchParams.get("error");
    if (errorMsg) {
      toast.error(errorMsg);
    }
    const rTo = searchParams.get("redirect");
    if (rTo) {
      setRedirectTo(rTo);
    }
    if (searchParams.get("message") === "confirm-email") {
      setConfirmEmailNotice(true);
    }
    if (searchParams.get("message") === "email-confirmed") {
      setEmailConfirmedNotice(true);
    }
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    setError(null);
    startTransition(async () => {
      // Signing in on the browser client (rather than via a server action)
      // is what lets CartProvider/WishlistProvider's onAuthStateChange
      // listeners fire immediately, and it shares the same auth cookies
      // the server reads — router.refresh() below then forces Header and
      // any other server-rendered data to pick those up right away too.
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setError(error.message);
        return;
      }

      router.push(redirectTo);
      router.refresh();
    });
  };

  if (checkingAuth) return null;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-charcoal">
          Welcome back
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Enter your email to sign in to your account
        </p>
      </div>

      {confirmEmailNotice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-petal/20 bg-blush/20 p-4 text-sm text-charcoal">
          <MailCheck className="w-4 h-4 mt-0.5 shrink-0 text-rose-petal" />
          <p>
            Account created! Please check your email to confirm your account, then sign in below.
          </p>
        </div>
      )}

      {emailConfirmedNotice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-50 p-4 text-sm text-charcoal">
          <MailCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
          <p>
            <strong>Email confirmed!</strong> You can now sign in below.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-petal/20 bg-blush/20 p-3 text-sm text-charcoal">
          {error}
        </div>
      )}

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
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href={`/forgot-password?redirect=${encodeURIComponent(redirectTo)}`}
              className="text-xs text-muted-foreground underline hover:text-rose-petal"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            required
            disabled={isPending}
          />
        </div>

        <ShimmerButton className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Signing in...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <LogIn className="w-4 h-4" /> Sign In
            </span>
          )}
        </ShimmerButton>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border/50" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-muted-foreground">
            Or continue with
          </span>
        </div>
      </div>

      <Button
        variant="outline"
        className="w-full bg-white hover:bg-gray-50"
        onClick={() => {
          startTransition(async () => {
            await signInWithGoogle(redirectTo);
          });
        }}
        disabled={isPending}
      >
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <FaGoogle className="mr-2 h-4 w-4" />
        )}
        Google
      </Button>

      <div className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          href={`/register${redirectTo !== "/" ? `?redirect=${redirectTo}` : ""}`}
          className="underline hover:text-rose-petal"
        >
          Sign up
        </Link>
      </div>
    </div>
  );
}
