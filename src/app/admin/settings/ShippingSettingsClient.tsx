"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save, Truck, Fuel, Package, Receipt, Warehouse, Percent } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { UnsavedChangesDialog } from "@/components/admin/UnsavedChangesDialog";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { setPostExShippingConfig } from "../actions";
import {
  PROVINCES,
  ZONE_LABELS,
  type ShippingConfig,
  type ShippingZone,
} from "@/lib/shipping";

// ── Local layout helpers (mirrors DiscountFormShared's pattern) ────────────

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

type RateFields = { tier1: string; tier2: string; additionalSlab: string };
type FormState = {
  warehouseCity: string;
  warehouseProvince: string;
  freeShippingThreshold: string;
  fuelSurchargeRate: string; // percent, e.g. "35"
  upfrontPaymentFee: string;
  rates: Record<ShippingZone, RateFields>;
  flyerPrices: { small: string; medium: string; large: string; xl: string };
  flyerWeightThresholdsKg: { small: string; medium: string; large: string };
  fragileStickerPrice: string;
  chargePackagingCost: boolean;
  taxRate: string; // percent
  discountShippingThreshold: string;
};

function toFormState(config: ShippingConfig): FormState {
  const zone = (z: ShippingZone): RateFields => ({
    tier1: String(config.rates[z].tier1),
    tier2: String(config.rates[z].tier2),
    additionalSlab: String(config.rates[z].additionalSlab),
  });
  return {
    warehouseCity: config.warehouseCity,
    warehouseProvince: config.warehouseProvince,
    freeShippingThreshold: String(config.freeShippingThreshold),
    fuelSurchargeRate: String(config.fuelSurchargeRate * 100),
    upfrontPaymentFee: String(config.upfrontPaymentFee),
    rates: {
      within_city: zone("within_city"),
      same_province: zone("same_province"),
      cross_province: zone("cross_province"),
    },
    flyerPrices: {
      small: String(config.flyerPrices.small),
      medium: String(config.flyerPrices.medium),
      large: String(config.flyerPrices.large),
      xl: String(config.flyerPrices.xl),
    },
    flyerWeightThresholdsKg: {
      small: String(config.flyerWeightThresholdsKg.small),
      medium: String(config.flyerWeightThresholdsKg.medium),
      large: String(config.flyerWeightThresholdsKg.large),
    },
    fragileStickerPrice: String(config.fragileStickerPrice),
    chargePackagingCost: config.chargePackagingCost,
    taxRate: String(config.taxRate * 100),
    discountShippingThreshold: String(config.discountShippingThreshold),
  };
}

function toConfig(form: FormState): ShippingConfig {
  const num = (v: string) => Number(v) || 0;
  const zone = (z: ShippingZone) => ({
    tier1: num(form.rates[z].tier1),
    tier2: num(form.rates[z].tier2),
    additionalSlab: num(form.rates[z].additionalSlab),
  });
  return {
    warehouseCity: form.warehouseCity.trim(),
    warehouseProvince: form.warehouseProvince,
    freeShippingThreshold: num(form.freeShippingThreshold),
    fuelSurchargeRate: num(form.fuelSurchargeRate) / 100,
    upfrontPaymentFee: num(form.upfrontPaymentFee),
    rates: {
      within_city: zone("within_city"),
      same_province: zone("same_province"),
      cross_province: zone("cross_province"),
    },
    flyerPrices: {
      small: num(form.flyerPrices.small),
      medium: num(form.flyerPrices.medium),
      large: num(form.flyerPrices.large),
      xl: num(form.flyerPrices.xl),
    },
    flyerWeightThresholdsKg: {
      small: num(form.flyerWeightThresholdsKg.small),
      medium: num(form.flyerWeightThresholdsKg.medium),
      large: num(form.flyerWeightThresholdsKg.large),
    },
    fragileStickerPrice: num(form.fragileStickerPrice),
    chargePackagingCost: form.chargePackagingCost,
    taxRate: num(form.taxRate) / 100,
    discountShippingThreshold: num(form.discountShippingThreshold),
  };
}

const ZONE_ORDER: ShippingZone[] = ["within_city", "same_province", "cross_province"];

export function ShippingSettingsClient({ initialConfig }: { initialConfig: ShippingConfig }) {
  const [form, setForm] = useState<FormState>(() => toFormState(initialConfig));
  const [baseline, setBaseline] = useState<FormState>(() => toFormState(initialConfig));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);
  const { isConfirmOpen, confirmLeave, cancelLeave, setClean } = useUnsavedChangesGuard(isDirty);

  function updateRate(zone: ShippingZone, field: keyof RateFields, value: string) {
    setForm((f) => ({ ...f, rates: { ...f.rates, [zone]: { ...f.rates[zone], [field]: value } } }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await setPostExShippingConfig(toConfig(form));
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      setBaseline(form);
      setClean();
      toast.success("Shipping settings saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save shipping settings");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {/* ── Warehouse & Free Shipping ──────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Warehouse Origin"
          icon={Warehouse}
          hint="Used to decide the delivery zone: same city as this = Within-City, same province = Same Province, otherwise Province to Province."
        />
        <Field label="Warehouse City">
          <Input
            value={form.warehouseCity}
            onChange={(e) => setForm((f) => ({ ...f, warehouseCity: e.target.value }))}
            className="max-w-xs"
            placeholder="e.g. Lahore"
          />
        </Field>
        <Field label="Warehouse Province">
          <select
            value={form.warehouseProvince}
            onChange={(e) => setForm((f) => ({ ...f, warehouseProvince: e.target.value }))}
            className="h-9 max-w-xs w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {PROVINCES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Field>
      </div>

      {/* ── Shipping Discount ─────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Shipping Discount"
          icon={Percent}
          hint="Discount shipping rate applies once the cart subtotal is equal to or above the discount threshold. Free shipping threshold applies once the cart subtotal is equal to or above the free shipping threshold."
        />
        <Field label="Free Shipping Threshold" hint="Cart subtotal (PKR) at or above which the entire shipping charge — delivery, surcharge, packaging, and tax — is waived.">
          <Input
            type="number" min="0" step="1"
            value={form.freeShippingThreshold}
            onChange={(e) => setForm((f) => ({ ...f, freeShippingThreshold: e.target.value }))}
            className="max-w-xs"
          />
        </Field>
        <Field label="Discount Threshold" hint="Cart subtotal (PKR) at which the 50% shipping rate kicks in — should be lower than Free Shipping Threshold.">
          <Input
            type="number" min="0" step="1"
            value={form.discountShippingThreshold}
            onChange={(e) => setForm((f) => ({ ...f, discountShippingThreshold: e.target.value }))}
            className="max-w-xs"
          />
        </Field>
      </div>

      {/* ── Zone Rate Table ────────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Base Rate Matrix"
          icon={Truck}
          hint="PKR. Weight is billed in 0.5kg slabs — every fraction above 1.0kg rounds up to the next Additional Slab."
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Zone</th>
                <th className="py-2 px-2 font-medium">Tier 1 (0–0.5kg)</th>
                <th className="py-2 px-2 font-medium">Tier 2 (0.51–1.0kg)</th>
                <th className="py-2 px-2 font-medium">Additional Slab (per 0.5kg)</th>
              </tr>
            </thead>
            <tbody>
              {ZONE_ORDER.map((zone) => (
                <tr key={zone} className="border-t border-border">
                  <td className="py-2.5 pr-4 font-medium text-foreground whitespace-nowrap">{ZONE_LABELS[zone]}</td>
                  <td className="py-2.5 px-2">
                    <Input type="number" min="0" step="1" value={form.rates[zone].tier1} onChange={(e) => updateRate(zone, "tier1", e.target.value)} className="w-28" />
                  </td>
                  <td className="py-2.5 px-2">
                    <Input type="number" min="0" step="1" value={form.rates[zone].tier2} onChange={(e) => updateRate(zone, "tier2", e.target.value)} className="w-28" />
                  </td>
                  <td className="py-2.5 px-2">
                    <Input type="number" min="0" step="1" value={form.rates[zone].additionalSlab} onChange={(e) => updateRate(zone, "additionalSlab", e.target.value)} className="w-28" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Surcharges & Fees ──────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Fuel Surcharge & Fees" icon={Fuel} hint="Fuel surcharge is applied to the base delivery rate only — not to packaging or tax." />
        <Field label="Fuel Surcharge">
          <div className="relative max-w-xs">
            <Input type="number" min="0" step="0.01" value={form.fuelSurchargeRate} onChange={(e) => setForm((f) => ({ ...f, fuelSurchargeRate: e.target.value }))} className="pr-8" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
          </div>
        </Field>
        <Field label="Upfront Payment Fee">
          <Input type="number" min="0" step="1" value={form.upfrontPaymentFee} onChange={(e) => setForm((f) => ({ ...f, upfrontPaymentFee: e.target.value }))} className="max-w-xs" />
        </Field>
      </div>

      {/* ── Packaging ──────────────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Packaging"
          icon={Package}
          hint="Flyer size is auto-picked from the cart's total weight at checkout; the customer can flag an order as fragile to add the sticker fee."
        />
        <Field label="Flyer Prices (PKR)">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-lg">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Small (10x12)</p>
              <Input type="number" min="0" step="1" value={form.flyerPrices.small} onChange={(e) => setForm((f) => ({ ...f, flyerPrices: { ...f.flyerPrices, small: e.target.value } }))} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Medium (12x16)</p>
              <Input type="number" min="0" step="1" value={form.flyerPrices.medium} onChange={(e) => setForm((f) => ({ ...f, flyerPrices: { ...f.flyerPrices, medium: e.target.value } }))} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Large (14x19)</p>
              <Input type="number" min="0" step="1" value={form.flyerPrices.large} onChange={(e) => setForm((f) => ({ ...f, flyerPrices: { ...f.flyerPrices, large: e.target.value } }))} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">XL (18x21)</p>
              <Input type="number" min="0" step="1" value={form.flyerPrices.xl} onChange={(e) => setForm((f) => ({ ...f, flyerPrices: { ...f.flyerPrices, xl: e.target.value } }))} />
            </div>
          </div>
        </Field>

        <Field label="Flyer Weight Breakpoints (kg)" hint="Cart weight up to each value uses that size; anything above the largest uses XL.">
          <div className="grid grid-cols-3 gap-3 max-w-sm">
            <div>
              <p className="text-xs text-muted-foreground mb-1">≤ Small</p>
              <Input type="number" min="0" step="0.1" value={form.flyerWeightThresholdsKg.small} onChange={(e) => setForm((f) => ({ ...f, flyerWeightThresholdsKg: { ...f.flyerWeightThresholdsKg, small: e.target.value } }))} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">≤ Medium</p>
              <Input type="number" min="0" step="0.1" value={form.flyerWeightThresholdsKg.medium} onChange={(e) => setForm((f) => ({ ...f, flyerWeightThresholdsKg: { ...f.flyerWeightThresholdsKg, medium: e.target.value } }))} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">≤ Large</p>
              <Input type="number" min="0" step="0.1" value={form.flyerWeightThresholdsKg.large} onChange={(e) => setForm((f) => ({ ...f, flyerWeightThresholdsKg: { ...f.flyerWeightThresholdsKg, large: e.target.value } }))} />
            </div>
          </div>
        </Field>
        <Field label="Fragile Sticker (PKR)">
          <Input type="number" min="0" step="1" value={form.fragileStickerPrice} onChange={(e) => setForm((f) => ({ ...f, fragileStickerPrice: e.target.value }))} className="max-w-xs" />
        </Field>
        <Field
          label="Charge for Packaging"
          hint={
            form.chargePackagingCost
              ? "On: customers are charged for the flyer + fragile sticker (folded into the Shipping line, so it's still waived on free-shipping orders)."
              : "Off: packaging is free — flyer and fragile-sticker costs are never charged, regardless of order weight or the fragile flag."
          }
        >
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <Checkbox
              checked={form.chargePackagingCost}
              onCheckedChange={(v) => setForm((f) => ({ ...f, chargePackagingCost: v === true }))}
            />
            Charge customers for packaging cost
          </label>
        </Field>
      </div>

      {/* ── Sales Tax ──────────────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Provincial Sales Tax"
          icon={Receipt}
          hint="PostEx rates are exclusive of tax — the relevant PST/GST is applied on top of delivery + surcharge + packaging. This is a single rate based on where the business is registered (Warehouse Province above), not the customer's destination — so there's only one field here, not one per province."
        />
        <Field label="Tax Rate">
          <div className="relative max-w-xs">
            <Input
              type="number" min="0" step="0.01"
              value={form.taxRate}
              onChange={(e) => setForm((f) => ({ ...f, taxRate: e.target.value }))}
              className="pr-8"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
          </div>
        </Field>
      </div>

      {/* ── Actions ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-end gap-4 pt-6 border-t border-border">
        <Button type="submit" disabled={isSubmitting || !isDirty} size="sm">
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>

      <UnsavedChangesDialog open={isConfirmOpen} onStay={cancelLeave} onLeave={confirmLeave} />
    </form>
  );
}
