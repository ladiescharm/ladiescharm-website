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
            Returns, Refunds & Cancellations
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated: July 2026
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-border/50 p-8 lg:p-12 space-y-8 text-sm text-charcoal/80 leading-relaxed">
          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Order Cancellations</h2>
            <p>You can instantly cancel your order anytime before it has entered processing or been shipped by the administrator.</p>
            <ul className="list-disc list-inside mt-2 space-y-1 ml-4">
              <li>Log in and navigate to your <strong>My Orders</strong> dashboard.</li>
              <li>Click the <strong>Cancel Order</strong> button next to the order.</li>
              <li>Provide a brief reason for the cancellation.</li>
              <li>If your order was paid online via RapidGateway, your refund will be marked as pending and processed manually by our team.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Return Eligibility</h2>
            <p>We accept returns and exchanges within <strong>3 days</strong> of delivery, provided:</p>
            <ul className="list-disc list-inside mt-2 space-y-1 ml-4">
              <li>The product is unused, unworn, and in its original packaging</li>
              <li>You have the original receipt or order confirmation</li>
              <li>The product is not a customised or personalised item (unless defective)</li>
              <li>Beads and findings are returned in their original sealed packaging</li>
            </ul>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">How to Request a Return</h2>
            <p>We have made it easy to request a return directly from your account:</p>
            <ol className="list-decimal list-inside space-y-2 ml-4 mt-2">
              <li>Log in and navigate to your <strong>My Orders</strong> dashboard.</li>
              <li>Find the delivered order and click <strong>Initiate Return</strong>.</li>
              <li>Select your reason for return and submit the request.</li>
              <li>Our team will review your request. You may be asked to provide clear photos if the product is defective.</li>
              <li>Once approved, ship the product back using a trackable courier service.</li>
            </ol>
            <p className="mt-3 text-muted-foreground text-xs italic">
              *Alternatively, you can contact us via WhatsApp or email with your order number.
            </p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Exchanges</h2>
            <p>We offer direct exchanges for size, colour, or style (subject to availability). The exchange process follows the same steps as returns. If the exchanged item has a price difference, we will adjust accordingly.</p>
          </section>

          <section>
            <h2 className="font-heading text-xl font-bold text-charcoal mb-3">Refund Process</h2>
            <p>If your return is approved or you cancel an already paid order, refunds are processed as follows:</p>
            <ul className="list-disc list-inside space-y-1 ml-4 mt-2">
              <li><strong>Online Payments (RapidGateway):</strong> Once approved, our team manually issues the refund to the original card used during checkout via the RapidGateway merchant portal. Please allow a few business days after that for the funds to reflect in your account, depending on your bank's processing times.</li>
              <li><strong>Cash on Delivery (COD):</strong> Refunds are issued via bank transfer, JazzCash, or Easypaisa after the returned product is inspected.</li>
              <li>Shipping charges are non-refundable unless the return is due to our error.</li>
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
