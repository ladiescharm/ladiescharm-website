"use client";

import { useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { updatePassword } from "@/app/profile/actions";
import { toast } from "sonner";
import { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { Lock } from "lucide-react";

export default function SecurityPage() {
  const [isPending, startTransition] = useTransition();
  const [user, setUser] = useState<User | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
  }, [supabase]);

  const isGoogleUser = user?.app_metadata?.provider === "google";

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    startTransition(async () => {
      const result = await updatePassword(formData);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Password updated successfully");
        (e.target as HTMLFormElement).reset();
      }
    });
  };

  if (!user) return <div className="animate-pulse h-40 bg-muted/50 rounded-xl w-full"></div>;

  if (isGoogleUser) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your account security.
          </p>
        </div>
        <div className="bg-muted/20 border border-primary/20 rounded-xl p-6 flex flex-col items-center text-center">
          <Lock className="w-10 h-10 text-primary mb-3" />
          <h2 className="text-lg font-bold text-foreground">Google Sign-In Account</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-sm">
            You are signed in with Google. You do not have a separate password for this account. To change your password, please do so through your Google Account settings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Ensure your account is using a long, random password to stay secure.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            required
            disabled={isPending}
            minLength={6}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            disabled={isPending}
            minLength={6}
          />
        </div>

        <ShimmerButton type="submit" disabled={isPending} className="mt-4">
          {isPending ? "Updating..." : "Update Password"}
        </ShimmerButton>
      </form>
    </div>
  );
}
