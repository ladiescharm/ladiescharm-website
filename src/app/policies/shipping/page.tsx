import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Shipping Policy",
  description: "Ladies Charm shipping policy — delivery times, charges, and shipping partners across Pakistan.",
};

export default function ShippingPage() {
  return (
    <div className="min-h-screen bg-ivory">
      <div className="bg-linear-to-r from-blush via-champagne to-blush py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            Shipping Policy
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: January 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-charcoal/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Delivery Coverage</h2>
            <p>We deliver nationwide across Pakistan through our trusted shipping partners: <strong>Leopard Courier</strong> and <strong>PostEx</strong>. We reach all major cities and most smaller towns.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Delivery Charges</h2>
            <div className="bg-blush/30 rounded-xl p-4">
              <ul className="space-y-2">
                <li className="flex justify-between"><span>Orders above Rs. 3,000</span> <strong className="text-green-600">Free Shipping</strong></li>
                <li className="flex justify-between"><span>Orders below Rs. 3,000</span> <strong>Rs. 200</strong></li>
              </ul>
            </div>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Estimated Delivery Time</h2>
            <div className="bg-blush/30 rounded-xl p-4">
              <ul className="space-y-2">
                <li className="flex justify-between"><span>Major cities (Karachi, Lahore, Islamabad)</span> <strong>2–3 business days</strong></li>
                <li className="flex justify-between"><span>Other cities</span> <strong>3–5 business days</strong></li>
                <li className="flex justify-between"><span>Remote areas</span> <strong>5–7 business days</strong></li>
              </ul>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Delivery times are estimates and may vary due to weather, holidays, or courier delays.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Order Tracking</h2>
            <p>Once your order is dispatched, you will receive a tracking number via SMS or WhatsApp. You can track your parcel through the courier&apos;s website.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Questions?</h2>
            <p>For delivery inquiries, please <Link href="/contact" className="text-rose-petal hover:underline">contact our support team</Link>.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
