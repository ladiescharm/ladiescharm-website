import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Ladies Charm terms and conditions for using our website and placing orders.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="bg-linear-to-r from-muted via-secondary to-muted py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            Terms & Conditions
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: January 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-card rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-foreground/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">General</h2>
            <p>By placing an order on Ladies Charm, you agree to these terms and conditions. Please read them carefully before completing your purchase.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Orders & Pricing</h2>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>All prices are listed in Pakistani Rupees (PKR) and include applicable taxes.</li>
              <li>We reserve the right to modify prices without prior notice.</li>
              <li>Orders are confirmed after verification via phone or WhatsApp.</li>
              <li>We reserve the right to cancel orders if the product is out of stock.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Product Descriptions</h2>
            <p>We strive to display product colours and details as accurately as possible. However, slight variations may occur due to monitor settings and photography lighting. Bead counts and sizes are approximate.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Customisation</h2>
            <p>Customised orders (colour, size, material selections) are processed based on your specifications. Please double-check your selections before placing the order. Customised items may not be eligible for return unless defective.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Limitation of Liability</h2>
            <p>Ladies Charm shall not be liable for any indirect, incidental, or consequential damages arising from the use of our products or website.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-foreground mb-3">Contact</h2>
            <p>For any questions about these terms, please <Link href="/contact" className="text-primary hover:underline">reach out to us</Link>.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
