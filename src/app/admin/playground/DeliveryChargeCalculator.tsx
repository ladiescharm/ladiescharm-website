"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  calculateShippingCost,
  ZONE_LABELS,
  PROVINCES,
  type ShippingConfig,
} from "@/lib/shipping";
import { formatPrice } from "@/lib/utils";

/**
 * Playground probe for the live PostEx shipping engine — same
 * calculateShippingCost() the checkout page runs, so an admin can sanity-check
 * a weight/destination pair before shipping a rate change. Nothing is written.
 */
export function DeliveryChargeCalculator({ config }: { config: ShippingConfig }) {
  const [weight, setWeight] = useState("500");
  const [unit, setUnit] = useState<"g" | "kg">("g");
  const [quantity, setQuantity] = useState("1");
  const [city, setCity] = useState("Lahore");
  const [province, setProvince] = useState<string>("Punjab");
  const [subtotal, setSubtotal] = useState("0");
  const [fragile, setFragile] = useState(false);

  const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const weightKg = num(weight) * (unit === "g" ? 1 / 1000 : 1) * Math.max(1, num(quantity));

  const r = useMemo(
    () =>
      calculateShippingCost({
        cartSubtotal: num(subtotal),
        weightKg,
        destCity: city,
        destProvince: province,
        isFragile: fragile,
        config,
      }),
    [subtotal, weightKg, city, province, fragile, config]
  );

  const rows: [string, string][] = [
    ["Zone", `${ZONE_LABELS[r.zone]}${r.zone === "within_city" ? ` (${config.warehouseCity})` : ""}`],
    ["Billable weight", `${weightKg.toFixed(3)} kg`],
    ["Base rate", formatPrice(r.baseRate)],
    [`Fuel surcharge (${Math.round(r.fuelSurchargeRate * 100)}%)`, formatPrice(r.fuelSurcharge)],
    [`Packaging (${r.flyerSize} flyer${r.isFragile ? " + fragile" : ""})`, formatPrice(r.packagingCost)],
    [`Sales tax (${Math.round(r.taxRate * 100)}%)`, formatPrice(r.salesTax)],
  ];
  if (r.discountAmount > 0) rows.push(["Shipping discount", `−${formatPrice(r.discountAmount)}`]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="dc-weight">Weight</Label>
          <div className="flex gap-2">
            <Input
              id="dc-weight"
              type="number"
              min="0"
              step="any"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
            <Select value={unit} onValueChange={(v) => setUnit(v as "g" | "kg")}>
              <SelectTrigger className="w-24 shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="g">grams</SelectItem>
                <SelectItem value="kg">kg</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dc-qty">Quantity</Label>
          <Input
            id="dc-qty"
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dc-city">Destination city</Label>
          <Input
            id="dc-city"
            placeholder="e.g. Lahore"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Destination province</Label>
          <Select value={province} onValueChange={setProvince}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVINCES.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dc-subtotal">Cart subtotal (PKR)</Label>
          <Input
            id="dc-subtotal"
            type="number"
            min="0"
            step="any"
            value={subtotal}
            onChange={(e) => setSubtotal(e.target.value)}
          />
          <p className="text-[11px] text-muted-foreground">
            Drives the {formatPrice(config.discountShippingThreshold)} discount and{" "}
            {formatPrice(config.freeShippingThreshold)} free-shipping tiers.
          </p>
        </div>

        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <Checkbox
              checked={fragile}
              onCheckedChange={(v) => setFragile(v === true)}
            />
            Fragile item
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-secondary/30 p-4">
        <table className="w-full text-sm">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-b border-border/40 last:border-0">
                <td className="py-1.5 text-muted-foreground">{label}</td>
                <td className="py-1.5 text-right font-medium text-foreground">{value}</td>
              </tr>
            ))}
            <tr>
              <td className="pt-3 font-semibold text-foreground">Delivery charge</td>
              <td className="pt-3 text-right text-lg font-bold text-primary">
                {r.isFreeShipping ? "Free" : formatPrice(r.total)}
              </td>
            </tr>
          </tbody>
        </table>
        {r.isFreeShipping && (
          <p className="mt-2 text-xs text-success">
            Free shipping — cart is at or above {formatPrice(config.freeShippingThreshold)}.
          </p>
        )}
      </div>
    </div>
  );
}
