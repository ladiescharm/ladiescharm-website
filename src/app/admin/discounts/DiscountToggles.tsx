"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Percent, Sparkles } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { setSignupRewardActive, setStoreSaleActive } from "./actions";

interface SignupReward {
  code: string;
  discount_percent: number;
  is_active: boolean;
  max_uses_per_user: number;
}

interface StoreSale {
  name: string;
  discount_percent: number;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
}

export function DiscountToggles({
  signupReward,
  storeSale,
}: {
  signupReward: SignupReward | null;
  storeSale: StoreSale | null;
}) {
  const router = useRouter();
  const [signupActive, setSignupActive] = React.useState(signupReward?.is_active ?? false);
  const [saleActive, setSaleActive] = React.useState(storeSale?.is_active ?? false);
  const [pending, setPending] = React.useState<"signup" | "sale" | null>(null);

  const onToggleSignup = async (next: boolean) => {
    setSignupActive(next);
    setPending("signup");
    const res = await setSignupRewardActive(next);
    setPending(null);
    if (res?.error) {
      setSignupActive(!next);
      toast.error(`Signup reward: ${res.error}`);
      return;
    }
    toast.success(`Signup reward ${next ? "enabled" : "disabled"}`);
    router.refresh();
  };

  const onToggleSale = async (next: boolean) => {
    setSaleActive(next);
    setPending("sale");
    const res = await setStoreSaleActive(next);
    setPending(null);
    if (res?.error) {
      setSaleActive(!next);
      toast.error(`Store-wide sale: ${res.error}`);
      return;
    }
    toast.success(`Store-wide sale ${next ? "enabled" : "disabled"}`);
    router.refresh();
  };

  const saleEnded = Boolean(storeSale?.ends_at && new Date(storeSale.ends_at) < new Date());

  return (
    <div className="shrink-0 grid gap-3 border-b border-border bg-background px-6 py-4 sm:grid-cols-2">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/60 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Signup Reward
          </div>
          {signupReward ? (
            <p className="mt-1 truncate text-sm">
              <span className="font-mono font-semibold tracking-wider">{signupReward.code}</span>
              <span className="text-muted-foreground">
                {" "}
                · {signupReward.discount_percent}% off · {signupReward.max_uses_per_user} uses/customer
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not configured</p>
          )}
        </div>
        <Switch
          checked={signupActive}
          onCheckedChange={onToggleSignup}
          disabled={!signupReward || pending === "signup"}
          aria-label="Enable signup reward"
        />
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/60 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Percent className="h-3.5 w-3.5 text-primary" />
            Store-Wide Sale
          </div>
          {storeSale ? (
            <p className="mt-1 truncate text-sm">
              <span className="font-semibold">{storeSale.name}</span>
              <span className="text-muted-foreground">
                {" "}
                · {storeSale.discount_percent}% off
                {saleEnded ? " · ended (won't show)" : ""}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not configured</p>
          )}
        </div>
        <Switch
          checked={saleActive}
          onCheckedChange={onToggleSale}
          disabled={!storeSale || pending === "sale"}
          aria-label="Enable store-wide sale"
        />
      </div>
    </div>
  );
}
