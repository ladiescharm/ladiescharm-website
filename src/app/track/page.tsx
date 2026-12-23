import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackOrderClient } from "./TrackOrderClient";

export const metadata: Metadata = {
  title: "Track Your Order",
  description:
    "Check live status and PostEx courier updates for your Ladies Charm order using your order number and phone number.",
};

export default function TrackOrderPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="bg-linear-to-r from-muted via-secondary to-muted">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 text-center">
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-primary mb-2">
            Order Lookup
          </p>
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            Track Your Order
          </h1>
          <p className="mt-3 text-sm sm:text-base text-foreground/70 max-w-md mx-auto">
            Enter your order number and the phone number you placed the order with to view live status and courier details.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Suspense fallback={null}>
          <TrackOrderClient />
        </Suspense>
      </div>
    </div>
  );
}
