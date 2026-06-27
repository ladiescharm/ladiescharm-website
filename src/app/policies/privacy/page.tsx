import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Ladies Charm privacy policy — how we collect, use, and protect your information.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-ivory">
      <div className="bg-linear-to-r from-blush via-champagne to-blush py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            Privacy Policy
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: January 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-charcoal/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Information We Collect</h2>
            <p>When you place an order on Ladies Charm, we collect the following personal information:</p>
            <ul className="list-disc list-inside mt-2 space-y-1 ml-4">
              <li>Your name, email address, and phone number</li>
              <li>Shipping and billing address</li>
              <li>Order details and preferences</li>
              <li>Communication history with our support team</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">How We Use Your Information</h2>
            <p>We use your information solely to:</p>
            <ul className="list-disc list-inside mt-2 space-y-1 ml-4">
              <li>Process and fulfil your orders</li>
              <li>Send you order updates and shipping notifications</li>
              <li>Respond to your inquiries and provide customer support</li>
              <li>Improve our products and services</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Data Protection</h2>
            <p>We take reasonable measures to protect your personal information from unauthorized access, alteration, or disclosure. Payment information is processed through secure, encrypted channels. We do not store credit card details on our servers.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Third-Party Sharing</h2>
            <p>We do not sell, trade, or otherwise transfer your personal information to third parties, except as necessary to fulfil your order (e.g., sharing delivery details with our shipping partners: Leopard Courier and PostEx).</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Contact</h2>
            <p>If you have questions about our privacy practices, please <Link href="/contact" className="text-rose-petal hover:underline">contact us</Link>.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
