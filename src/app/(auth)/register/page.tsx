"use client";

import { useTransition, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Button } from "@/components/ui/button";
import { signup, signInWithGoogle } from "@/app/(auth)/actions";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { FaGoogle } from "react-icons/fa";

export default function RegisterPage() {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [redirectTo, setRedirectTo] = useState<string>("/");
  const [error, setError] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Already signed in (real account)? No need to sign up again — bail out
  // before the form ever renders, so a returning signed-in user hitting
  // /register directly doesn't see a flash of the form before redirecting.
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
    const rTo = searchParams.get("redirect");
    if (rTo) {
      setRedirectTo(rTo);
    }
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.append("redirectTo", redirectTo);
    setError(null);

    startTransition(async () => {
      const result = await signup(formData);
      if (result?.error) {
        setError(result.error);
      }
    });
  };

  if (checkingAuth) return null;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-charcoal">
          Create an account
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Enter your details to create your account
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-petal/20 bg-blush/20 p-3 text-sm text-charcoal">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Full Name</Label>
          <Input
            id="name"
            name="name"
            type="text"
            placeholder="Jane Doe"
            required
            disabled={isPending}
          />
        </div>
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
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            required
            disabled={isPending}
          />
        </div>

        <ShimmerButton className="w-full" type="submit" disabled={isPending}>
          {isPending ? "Creating account..." : (
            <span className="flex items-center gap-2">
              <UserPlus className="w-4 h-4" /> Create Account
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
        <FaGoogle className="mr-2 h-4 w-4" />
        Google
      </Button>

      <div className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={`/login${redirectTo !== "/" ? `?redirect=${redirectTo}` : ""}`}
          className="underline hover:text-rose-petal"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
