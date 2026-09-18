"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Link2, Percent, Pencil, Save, Sparkles, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/ui/admin-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  setSignupRewardActive,
  setStoreSaleActive,
  updateSignupReward,
  updateStoreSale,
  updateShippingDiscounts,
  setReferralLinkConfig,
  type ReferralLinkConfig,
} from "./actions";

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

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(value: string): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

interface ShippingDiscounts {
  freeShippingThreshold: number;
  discountShippingThreshold: number;
}

export function DiscountToggles({
  signupReward,
  storeSale,
  shippingDiscounts,
  referralConfig,
  referralOptions,
}: {
  signupReward: SignupReward | null;
  storeSale: StoreSale | null;
  shippingDiscounts: ShippingDiscounts;
  referralConfig: ReferralLinkConfig | null;
  referralOptions: { value: string; label: string; group: string }[];
}) {
  const router = useRouter();
  const [signupActive, setSignupActive] = React.useState(signupReward?.is_active ?? false);
  const [saleActive, setSaleActive] = React.useState(storeSale?.is_active ?? false);
  const [pending, setPending] = React.useState<"signup" | "sale" | null>(null);

  const [editingSignup, setEditingSignup] = React.useState(false);
  const [editingSale, setEditingSale] = React.useState(false);
  const [editingShipping, setEditingShipping] = React.useState(false);
  const [editingReferral, setEditingReferral] = React.useState(false);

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
    <div className="shrink-0 grid gap-3 border-b border-border bg-background px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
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
                {" "}&middot; {signupReward.discount_percent}% off &middot; {signupReward.max_uses_per_user} uses/customer
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not configured</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {signupReward && (
            <button
              type="button"
              onClick={() => setEditingSignup(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Edit signup reward"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <Switch
            checked={signupActive}
            onCheckedChange={onToggleSignup}
            disabled={!signupReward || pending === "signup"}
            aria-label="Enable signup reward"
          />
        </div>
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
                {" "}&middot; {storeSale.discount_percent}% off
                {saleEnded ? " &middot; ended (won't show)" : ""}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not configured</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {storeSale && (
            <button
              type="button"
              onClick={() => setEditingSale(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Edit store-wide sale"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <Switch
            checked={saleActive}
            onCheckedChange={onToggleSale}
            disabled={!storeSale || pending === "sale"}
            aria-label="Enable store-wide sale"
          />
        </div>
      </div>

      <SignupRewardDialog
        reward={signupReward}
        open={editingSignup}
        onOpenChange={setEditingSignup}
        onSaved={() => { setEditingSignup(false); router.refresh(); }}
      />

      <StoreSaleDialog
        sale={storeSale}
        open={editingSale}
        onOpenChange={setEditingSale}
        onSaved={() => { setEditingSale(false); router.refresh(); }}
        saleEnded={saleEnded}
      />

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/60 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Truck className="h-3.5 w-3.5 text-primary" />
            Shipping Discounts
          </div>
          <p className="mt-1 truncate text-sm">
            <span className="text-muted-foreground">Free over </span>
            <span className="font-semibold">{shippingDiscounts.freeShippingThreshold.toLocaleString()} PKR</span>
            <span className="text-muted-foreground"> &middot; 50% off over </span>
            <span className="font-semibold">{shippingDiscounts.discountShippingThreshold.toLocaleString()} PKR</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingShipping(true)}
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Edit shipping discounts"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>

      <ShippingDiscountsDialog
        shippingDiscounts={shippingDiscounts}
        open={editingShipping}
        onOpenChange={setEditingShipping}
        onSaved={() => { setEditingShipping(false); router.refresh(); }}
      />

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/60 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Link2 className="h-3.5 w-3.5 text-primary" />
            Referral Link
          </div>
          {referralConfig ? (
            <p className="mt-1 truncate text-sm">
              <span className="text-muted-foreground">/?r=c → </span>
              <span className="font-semibold">
                {referralOptions.find(o => o.value === (
                  referralConfig.type === "promo" ? `promo:${referralConfig.code}` : referralConfig.type
                ))?.label ?? referralConfig.type}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Not configured</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditingReferral(true)}
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Edit referral link"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>

      <ReferralCouponDialog
        currentConfig={referralConfig}
        options={referralOptions}
        open={editingReferral}
        onOpenChange={setEditingReferral}
        onSaved={() => { setEditingReferral(false); router.refresh(); }}
      />
    </div>
  );
}

function SignupRewardDialog({
  reward,
  open,
  onOpenChange,
  onSaved,
}: {
  reward: SignupReward | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const [code, setCode] = React.useState(reward?.code ?? "");
  const [discountPercent, setDiscountPercent] = React.useState(String(reward?.discount_percent ?? ""));
  const [maxUses, setMaxUses] = React.useState(String(reward?.max_uses_per_user ?? ""));

  React.useEffect(() => {
    if (open && reward) {
      setCode(reward.code);
      setDiscountPercent(String(reward.discount_percent));
      setMaxUses(String(reward.max_uses_per_user));
    }
  }, [open, reward]);

  const handleSave = async () => {
    if (!code.trim()) { toast.error("Code is required"); return; }
    if (!discountPercent) { toast.error("Discount percent is required"); return; }
    if (!maxUses) { toast.error("Max uses per user is required"); return; }

    setSaving(true);
    try {
      const res = await updateSignupReward({
        code: code.trim(),
        discountPercent: Number(discountPercent),
        maxUsesPerUser: Math.trunc(Number(maxUses)),
        isActive: reward?.is_active ?? false,
      });
      if (res.error) throw new Error(res.error);
      toast.success("Signup reward updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Edit Signup Reward
          </DialogTitle>
          <DialogDescription>
            The discount code given to new customers after they register.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Field label="Code">
            <Input
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. CHARM15"
              className="font-mono"
            />
          </Field>
          <Field label="Discount Percent" hint="0–100">
            <Input
              type="number"
              min="0"
              max="100"
              value={discountPercent}
              onChange={e => setDiscountPercent(e.target.value)}
            />
          </Field>
          <Field label="Max Uses Per User" hint="How many times each customer can use this code">
            <Input
              type="number"
              min="1"
              step="1"
              value={maxUses}
              onChange={e => setMaxUses(e.target.value)}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StoreSaleDialog({
  sale,
  open,
  onOpenChange,
  onSaved,
  saleEnded,
}: {
  sale: StoreSale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  saleEnded: boolean;
}) {
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState(sale?.name ?? "");
  const [discountPercent, setDiscountPercent] = React.useState(String(sale?.discount_percent ?? ""));
  const [startsAt, setStartsAt] = React.useState(toDatetimeLocal(sale?.starts_at ?? new Date().toISOString()));
  const [endsAt, setEndsAt] = React.useState(toDatetimeLocal(sale?.ends_at ?? null));

  React.useEffect(() => {
    if (open && sale) {
      setName(sale.name);
      setDiscountPercent(String(sale.discount_percent));
      setStartsAt(toDatetimeLocal(sale.starts_at));
      setEndsAt(toDatetimeLocal(sale.ends_at));
    }
  }, [open, sale]);

  const handleSave = async () => {
    if (!name.trim()) { toast.error("Sale name is required"); return; }
    if (!discountPercent) { toast.error("Discount percent is required"); return; }
    if (!startsAt) { toast.error("Start date is required"); return; }

    setSaving(true);
    try {
      const res = await updateStoreSale({
        name: name.trim(),
        discountPercent: Number(discountPercent),
        startsAt: fromDatetimeLocal(startsAt) ?? new Date().toISOString(),
        endsAt: fromDatetimeLocal(endsAt),
        isActive: sale?.is_active ?? false,
      });
      if (res.error) throw new Error(res.error);
      toast.success("Store-wide sale updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Percent className="h-4 w-4 text-primary" />
            Edit Store-Wide Sale
          </DialogTitle>
          <DialogDescription>
            {saleEnded ? "This sale has ended." : "A live discount applied to all products."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Field label="Sale Name" hint="Shown on product cards and announcement bar">
            <Input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Summer Clearance"
            />
          </Field>
          <Field label="Discount Percent" hint="0–100">
            <Input
              type="number"
              min="0"
              max="100"
              value={discountPercent}
              onChange={e => setDiscountPercent(e.target.value)}
            />
          </Field>
          <Field label="Starts At">
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={e => setStartsAt(e.target.value)}
            />
          </Field>
          <Field label="Ends At" hint="Leave blank for no end">
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={e => setEndsAt(e.target.value)}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShippingDiscountsDialog({
  shippingDiscounts,
  open,
  onOpenChange,
  onSaved,
}: {
  shippingDiscounts: ShippingDiscounts;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const [freeThreshold, setFreeThreshold] = React.useState(String(shippingDiscounts.freeShippingThreshold));
  const [discountThreshold, setDiscountThreshold] = React.useState(String(shippingDiscounts.discountShippingThreshold));

  React.useEffect(() => {
    if (open) {
      setFreeThreshold(String(shippingDiscounts.freeShippingThreshold));
      setDiscountThreshold(String(shippingDiscounts.discountShippingThreshold));
    }
  }, [open, shippingDiscounts]);

  const handleSave = async () => {
    if (!freeThreshold) { toast.error("Free shipping threshold is required"); return; }
    if (!discountThreshold) { toast.error("Discount threshold is required"); return; }

    const free = Number(freeThreshold);
    const discount = Number(discountThreshold);

    if (free < 0 || discount < 0) { toast.error("Thresholds must be ≥ 0"); return; }
    if (discount >= free && free > 0) {
      toast.error("Discount threshold must be lower than free shipping threshold");
      return;
    }

    setSaving(true);
    try {
      const res = await updateShippingDiscounts({
        freeShippingThreshold: free,
        discountShippingThreshold: discount,
      });
      if (res.error) throw new Error(res.error);
      toast.success("Shipping discounts updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            Edit Shipping Discounts
          </DialogTitle>
          <DialogDescription>
            Threshold-based shipping discounts applied automatically at checkout.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Field label="Free Shipping Threshold" hint="Cart subtotal (PKR) at or above which shipping is fully free">
            <Input
              type="number"
              min="0"
              step="100"
              value={freeThreshold}
              onChange={e => setFreeThreshold(e.target.value)}
            />
          </Field>
          <Field label="Discount Threshold" hint="Cart subtotal (PKR) at or above which shipping is 50% off — must be lower than free threshold">
            <Input
              type="number"
              min="0"
              step="100"
              value={discountThreshold}
              onChange={e => setDiscountThreshold(e.target.value)}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReferralCouponDialog({
  currentConfig,
  options,
  open,
  onOpenChange,
  onSaved,
}: {
  currentConfig: ReferralLinkConfig | null;
  options: { value: string; label: string; group: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const [selected, setSelected] = React.useState("");

  React.useEffect(() => {
    if (open) {
      if (currentConfig) {
        setSelected(currentConfig.type === "promo" ? `promo:${currentConfig.code}` : currentConfig.type);
      } else {
        setSelected("");
      }
    }
  }, [open, currentConfig]);

  const handleSave = async () => {
    if (!selected) { toast.error("Select a discount"); return; }

    const config: ReferralLinkConfig = selected.startsWith("promo:")
      ? { type: "promo", code: selected.slice(6) }
      : { type: selected as ReferralLinkConfig["type"], code: null };

    setSaving(true);
    try {
      const res = await setReferralLinkConfig(config);
      if (res.error) throw new Error(res.error);
      toast.success("Referral link updated");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const groups = Array.from(new Set(options.map(o => o.group)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" />
            Referral Link
          </DialogTitle>
          <DialogDescription>
            Choose the discount shown when someone visits <code className="text-xs">/?r=c</code>. Share this link on social media or in messages, or print its QR code on a card.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          <Field label="Discount to show" hint="The popup displayed when the referral link is opened">
            <select
              value={selected}
              onChange={e => setSelected(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Select a discount…</option>
              {groups.map(group => (
                <optgroup key={group} label={group}>
                  {options.filter(o => o.group === group).map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          {selected && (
            <p className="mt-2 text-xs text-muted-foreground">
              Shareable link: <code className="font-mono text-foreground">/?r=c</code>
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
