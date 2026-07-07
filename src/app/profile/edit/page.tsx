"use client";

import { useTransition, useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { updateProfile } from "@/app/profile/actions";
import { toast } from "sonner";
import { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";

export default function EditProfilePage() {
  const [isPending, startTransition] = useTransition();
  const [user, setUser] = useState<User | null>(null);
  const [phone, setPhone] = useState("");
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user) {
        supabase.from("profiles").select("phone_number").eq("id", data.user.id).single()
          .then(({ data: p }) => { if (p?.phone_number) setPhone(p.phone_number); });
      }
    });
  }, [supabase]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateProfile(formData);
      if (result?.error) toast.error(result.error);
      else toast.success("Profile updated");
    });
  };

  if (!user) return <div className="animate-pulse h-32 bg-muted/30 rounded-lg w-full" />;

  return (
    <div className="space-y-10">
      <div className="border-b border-border pb-6">
        <h1 className="text-lg font-semibold text-foreground mb-0.5">Edit Profile</h1>
        <p className="text-sm text-muted-foreground">Update your personal information.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-0 max-w-lg">
        {/* Full Name */}
        <div className="grid grid-cols-1 gap-1.5 py-5 border-b border-border sm:grid-cols-[160px_1fr] sm:gap-6 sm:items-start">
          <div>
            <Label htmlFor="name" className="text-sm font-medium text-foreground">Full Name</Label>
          </div>
          <Input id="name" name="name" defaultValue={user.user_metadata?.full_name} placeholder="Jane Doe" disabled={isPending} />
        </div>

        {/* Email (read-only) */}
        <div className="grid grid-cols-1 gap-1.5 py-5 border-b border-border sm:grid-cols-[160px_1fr] sm:gap-6 sm:items-start">
          <div>
            <Label htmlFor="email" className="text-sm font-medium text-foreground">Email</Label>
            <p className="text-xs text-muted-foreground mt-0.5">Cannot be changed</p>
          </div>
          <Input id="email" name="email" defaultValue={user.email || ""} disabled className="text-muted-foreground" />
        </div>

        {/* Phone */}
        <div className="grid grid-cols-1 gap-1.5 py-5 border-b border-border sm:grid-cols-[160px_1fr] sm:gap-6 sm:items-start">
          <div>
            <Label htmlFor="phone" className="text-sm font-medium text-foreground">Phone</Label>
          </div>
          <Input id="phone" name="phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" disabled={isPending} />
        </div>

        {/* Submit */}
        <div className="pt-6 flex justify-end">
          <Button type="submit" disabled={isPending} size="sm">
            {isPending ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </form>
    </div>
  );
}
