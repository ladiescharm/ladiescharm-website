"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Zap, Trash2, Loader2, Mail, RefreshCw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { setAutoBookPostExSetting, setEmailTogglesSetting, clearPendingOrdersOlderThanOneHour, setDarazAskChannelSetting, type DarazAskChannel } from "../actions";
import { EMAIL_CATEGORIES, EMAIL_CATEGORY_INFO, type EmailToggles } from "@/lib/email/categories";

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

export function GeneralSettingsClient({ initialAutoBook, initialEmailToggles, initialDarazAskChannel }: { initialAutoBook: boolean; initialEmailToggles: EmailToggles; initialDarazAskChannel: DarazAskChannel }) {
  const [autoBook, setAutoBook] = useState(initialAutoBook);
  const [emailToggles, setEmailToggles] = useState(initialEmailToggles);
  const [darazAskChannel, setDarazAskChannel] = useState<DarazAskChannel>(initialDarazAskChannel);
  const [isTogglingSetting, setIsTogglingSetting] = useState(false);
  const [togglingCategory, setTogglingCategory] = useState<string | null>(null);
  const [isClearingPending, setIsClearingPending] = useState(false);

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

  async function handleEmailCategoryToggle(category: keyof EmailToggles) {
    const nextToggles = { ...emailToggles, [category]: !emailToggles[category] };
    setTogglingCategory(category);
    try {
      const res = await setEmailTogglesSetting(nextToggles);
      if (res.error) {
        toast.error("Failed to update email setting.");
      } else {
        setEmailToggles(nextToggles);
        toast.success(
          `${EMAIL_CATEGORY_INFO[category].label} ${nextToggles[category] ? "enabled" : "disabled"}`
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setTogglingCategory(null);
    }
  }

  async function handleClearPendingOrders() {
    if (!confirm("Are you sure you want to clear all unconfirmed pending orders created more than 1 hour ago? Stock will be restored.")) return;
    setIsClearingPending(true);
    try {
      const res = await clearPendingOrdersOlderThanOneHour();
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(
          res.count && res.count > 0
            ? `Successfully cleared ${res.count} pending order(s) older than 1 hour.`
            : "No pending orders older than 1 hour found."
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to clear pending orders.");
    } finally {
      setIsClearingPending(false);
    }
  }

  async function handleDarazChannelChange(channel: DarazAskChannel) {
    setIsTogglingSetting(true);
    try {
      const res = await setDarazAskChannelSetting(channel);
      if (res.error) {
        toast.error("Failed to update Daraz ask channel.");
      } else {
        setDarazAskChannel(channel);
        toast.success(`Daraz asks go to ${channel === "web" ? "the web (sync modal)" : "WhatsApp"}`);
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

      <Field
        label="Clear Pending Orders (>1h)"
        hint="Deletes abandoned checkout attempts sitting in 'pending' status for over 1 hour and restores their reserved inventory."
      >
        <Button
          variant="outline"
          size="sm"
          onClick={handleClearPendingOrders}
          disabled={isClearingPending}
          className="gap-2 text-xs font-medium text-destructive border-destructive/30 hover:bg-destructive/10"
        >
          {isClearingPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-3.5 h-3.5" />
          )}
          <span>{isClearingPending ? "Clearing..." : "Clear Orders Older Than 1 Hour"}</span>
        </Button>
      </Field>

      <SectionHeading
        title="Daraz Sync"
        icon={RefreshCw}
        hint="Where newly discovered Daraz products are reviewed and approved."
      />
      <Field
        label="Ask channel"
        hint="WhatsApp sends new-product asks as quote-reply messages to your admin numbers. Web opens the sync modal on /admin/products where you list, discard, and chat with the AI in the browser."
      >
        <div className="flex items-center gap-3">
          <div className="flex rounded-md border border-border p-0.5">
            {(["whatsapp", "web"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                disabled={isTogglingSetting}
                onClick={() => handleDarazChannelChange(ch)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  darazAskChannel === ch
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {ch === "web" ? "Web" : "WhatsApp"}
              </button>
            ))}
          </div>
        </div>
      </Field>

      <SectionHeading
        title="Notifications"
        icon={Mail}
        hint="Independently toggle each transactional email the store sends."
      />
      {EMAIL_CATEGORIES.map((category) => {
        const info = EMAIL_CATEGORY_INFO[category];
        return (
          <Field key={category} label={info.label} hint={info.hint}>
            <div className="flex items-center gap-3">
              <Switch
                checked={emailToggles[category]}
                onCheckedChange={() => handleEmailCategoryToggle(category)}
                disabled={togglingCategory === category}
              />
              <span className="text-sm text-muted-foreground">
                {emailToggles[category] ? "Enabled" : "Disabled"}
              </span>
            </div>
          </Field>
        );
      })}
    </div>
  );
}
