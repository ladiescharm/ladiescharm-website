"use client";

import { useTransition } from "react";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { updateNotifications } from "@/app/profile/actions";
import { toast } from "sonner";
import { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

export default function NotificationsPage() {
  const [isPending, startTransition] = useTransition();
  const [user, setUser] = useState<User | null>(null);
  const [prefs, setPrefs] = useState({
    email: true,
    sms: false,
    marketing: false
  });
  
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user) {
        // Try to load from profiles table first, otherwise check metadata fallback
        supabase.from('profiles').select('*').eq('id', data.user.id).single()
          .then(({ data: profileData }) => {
            if (profileData) {
              setPrefs({
                email: profileData.email_notifications,
                sms: profileData.sms_notifications,
                marketing: profileData.marketing_notifications,
              });
            } else if (data.user?.user_metadata?.notifications) {
              setPrefs(data.user.user_metadata.notifications);
            }
          });
      }
    });
  }, [supabase]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    startTransition(async () => {
      const result = await updateNotifications(formData);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Notification preferences updated");
      }
    });
  };

  if (!user) return <div className="animate-pulse h-40 bg-muted/50 rounded-xl w-full"></div>;

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Notification Preferences</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage how we communicate with you.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="space-y-4">
          <div className="flex flex-row items-start space-x-3 space-y-0 rounded-md border border-border/50 p-4">
            <Checkbox id="email" name="email" defaultChecked={prefs.email} />
            <div className="space-y-1 leading-none">
              <Label htmlFor="email" className="font-semibold text-foreground cursor-pointer">
                Email Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Receive emails about your order status, shipping updates, and account activity.
              </p>
            </div>
          </div>

          {/* <div className="flex flex-row items-start space-x-3 space-y-0 rounded-md border border-border/50 p-4">
            <Checkbox id="sms" name="sms" defaultChecked={prefs.sms} />
            <div className="space-y-1 leading-none">
              <Label htmlFor="sms" className="font-semibold text-foreground cursor-pointer">
                SMS Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Get text messages for important order updates (like Out for Delivery).
              </p>
            </div>
          </div> */}

          <div className="flex flex-row items-start space-x-3 space-y-0 rounded-md border border-border/50 p-4">
            <Checkbox id="marketing" name="marketing" defaultChecked={prefs.marketing} />
            <div className="space-y-1 leading-none">
              <Label htmlFor="marketing" className="font-semibold text-foreground cursor-pointer">
                Marketing Emails
              </Label>
              <p className="text-sm text-muted-foreground">
                Receive emails about new products, exclusive discounts, and special offers.
              </p>
            </div>
          </div>
        </div>

        <ShimmerButton type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save Preferences"}
        </ShimmerButton>
      </form>
    </div>
  );
}
