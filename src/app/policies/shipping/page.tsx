import type { Metadata } from "next";
import Link from "next/link";
import { getPostExShippingConfig } from "@/app/admin/actions";
import { ZONE_LABELS, SHIPPING_DISCOUNT_RATE, type ShippingZone } from "@/lib/shipping";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Shipping Policy",
  description: "Ladies Charm shipping policy — delivery times, charges, and shipping partners across Pakistan.",
};

const ZONE_ORDER: ShippingZone[] = ["within_city", "same_province", "cross_province"];

export default async function ShippingPage() {
  const config = await getPostExShippingConfig();
  const fuelPct = Math.round(config.fuelSurchargeRate * 100);
  const taxPct = Math.round(config.taxRate * 100);
  const discountPct = Math.round(SHIPPING_DISCOUNT_RATE * 100);
  const hasDiscountTier = config.discountShippingThreshold > 0 && config.discountShippingThreshold < config.freeShippingThreshold;

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-linear-to-r from-muted via-secondary to-muted py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            Shipping Policy
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: July 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-card rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-foreground/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Delivery Coverage</h2>
            <p>
              We deliver nationwide across Pakistan through our trusted shipping partner: <strong>PostEx</strong>,
              dispatching from our warehouse in <strong>{config.warehouseCity}, {config.warehouseProvince}</strong>.
              We reach all major cities and most smaller towns.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Delivery Charges</h2>
            <div className="bg-muted/30 rounded-xl p-4 mb-4">
              <ul className="space-y-2">
                <li className="flex justify-between">
                  <span>Orders {formatPrice(config.freeShippingThreshold)} and above</span>
                  <strong className="text-green-600">Free Shipping</strong>
                </li>
                {hasDiscountTier && (
                  <li className="flex justify-between">
                    <span>Orders {formatPrice(config.discountShippingThreshold)} – {formatPrice(config.freeShippingThreshold)}</span>
                    <strong>{discountPct}% off shipping</strong>
                  </li>
                )}
                <li className="flex justify-between">
                  <span>Orders below {formatPrice(hasDiscountTier ? config.discountShippingThreshold : config.freeShippingThreshold)}</span>
                  <strong>Standard rate (see below)</strong>
                </li>
              </ul>
            </div>

            <p className="mb-2 text-foreground">Standard delivery rates by zone, billed in 0.5kg slabs:</p>
            <div className="overflow-x-auto mb-4">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Zone</th>
                    <th className="py-2 px-2 font-medium">0–0.5kg</th>
                    <th className="py-2 px-2 font-medium">0.51–1kg</th>
                    <th className="py-2 px-2 font-medium">Per extra 0.5kg</th>
                  </tr>
                </thead>
                <tbody>
                  {ZONE_ORDER.map((zone) => (
                    <tr key={zone} className="border-t border-border/50">
                      <td className="py-2.5 pr-4 font-medium text-foreground whitespace-nowrap">{ZONE_LABELS[zone]}</td>
                      <td className="py-2.5 px-2">{formatPrice(config.rates[zone].tier1)}</td>
                      <td className="py-2.5 px-2">{formatPrice(config.rates[zone].tier2)}</td>
                      <td className="py-2.5 px-2">{formatPrice(config.rates[zone].additionalSlab)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
              <li>A {fuelPct}% fuel surcharge is added to the base delivery rate above.</li>
              <li>
                {config.chargePackagingCost
                  ? "Packaging (flyer + fragile-item sticker, where applicable) is charged separately based on order size."
                  : "Packaging is provided free of charge."}
              </li>
              <li>A {taxPct}% sales tax applies on top of the delivery, surcharge, and packaging total.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Estimated Delivery Time</h2>
            <div className="bg-muted/30 rounded-xl p-4">
              <ul className="space-y-2">
                <li className="flex justify-between"><span>Major cities (Karachi, Lahore, Islamabad)</span> <strong>2–3 business days</strong></li>
                <li className="flex justify-between"><span>Other cities</span> <strong>3–5 business days</strong></li>
                <li className="flex justify-between"><span>Remote areas</span> <strong>5–7 business days</strong></li>
              </ul>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Delivery times are estimates and may vary due to weather, holidays, or courier delays.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Order Tracking</h2>
            <p>Once your order is dispatched, you will receive a tracking number via SMS or WhatsApp. You can track your parcel through the courier&apos;s website.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Questions?</h2>
            <p>For delivery inquiries, please <Link href="/contact" className="text-primary hover:underline">contact our support team</Link>.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
