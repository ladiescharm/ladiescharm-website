"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Zap } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { setAutoBookPostExSetting } from "../actions";

// ── Local layout helpers (mirrors ShippingSettingsClient's pattern) ────────

function SectionHeading({ title, hint, icon: Icon }: { title: string; hint?: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex items-start gap-2.5 py-4 border-b border-border mb-6">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary mt-0.5">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground mt-1 normal-case tracking-normal">{hint}</p>}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6 items-start py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

export function GeneralSettingsClient({ initialAutoBook }: { initialAutoBook: boolean }) {
  const [autoBook, setAutoBook] = useState(initialAutoBook);
  const [isTogglingSetting, setIsTogglingSetting] = useState(false);

  async function handleAutoBookToggle() {
    const nextVal = !autoBook;
    setIsTogglingSetting(true);
    try {
      const res = await setAutoBookPostExSetting(nextVal);
      if (res.error) {
        toast.error("Failed to update Auto-Book setting.");
      } else {
        setAutoBook(nextVal);
        toast.success(nextVal ? "Auto-Book PostEx enabled" : "Auto-Book PostEx disabled");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setIsTogglingSetting(false);
    }
  }

  return (
    <div className="space-y-2">
      <SectionHeading
        title="Order Fulfillment"
        icon={Zap}
        hint="Store-wide toggles that affect how new orders are handled."
      />
      <Field
        label="Auto-Book PostEx"
        hint="Automatically books the courier as soon as an order is confirmed or paid — instead of requiring a manual 'Book PostEx' click on each order."
      >
        <div className="flex items-center gap-3">
          <Switch
            checked={autoBook}
            onCheckedChange={handleAutoBookToggle}
            disabled={isTogglingSetting}
          />
          <span className="text-sm text-muted-foreground">
            {autoBook ? "Enabled" : "Disabled"}
          </span>
        </div>
      </Field>
    </div>
  );
}
