import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Return & Exchange Policy",
  description: "Ladies Charm return and exchange policy — how to return or exchange products.",
};

export default function ReturnsPage() {
  return (
    <div className="min-h-screen bg-ivory">
      <div className="bg-linear-to-r from-blush via-champagne to-blush py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            Return & Exchange Policy
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: January 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-charcoal/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Return Eligibility</h2>
            <p>We accept returns and exchanges within <strong>7 days</strong> of delivery, provided:</p>
            <ul className="list-disc list-inside mt-2 space-y-1 ml-4">
              <li>The product is unused, unworn, and in its original packaging</li>
              <li>You have the original receipt or order confirmation</li>
              <li>The product is not a customised or personalised item (unless defective)</li>
              <li>Beads and findings are returned in their original sealed packaging</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">How to Request a Return</h2>
            <ol className="list-decimal list-inside space-y-2 ml-4">
              <li>Contact us via WhatsApp or email within 7 days of receiving your order</li>
              <li>Share your order number, product name, and reason for return</li>
              <li>Send clear photos of the product (and defect, if applicable)</li>
              <li>Our team will review and confirm the return within 24 hours</li>
              <li>Ship the product back using a trackable courier service</li>
            </ol>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Exchanges</h2>
            <p>We offer direct exchanges for size, colour, or style (subject to availability). The exchange process follows the same steps as returns. If the exchanged item has a price difference, we will adjust accordingly.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Refund Process</h2>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>Refunds are processed within 3–5 business days of receiving the returned product</li>
              <li>For COD orders, refunds are issued via bank transfer or JazzCash/Easypaisa</li>
              <li>Shipping charges are non-refundable unless the return is due to our error</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Damaged or Defective Products</h2>
            <p>If you receive a damaged or defective product, please <Link href="/contact" className="text-rose-petal hover:underline">contact us immediately</Link> with photos. We will arrange a free replacement or full refund at no additional cost to you.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
