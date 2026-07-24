import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /checkout — Next.js renders this instantly
 * (via an automatic Suspense boundary) the moment navigation starts, so
 * tapping through from the cart doesn't leave the screen looking frozen
 * while the checkout route's client bundle loads and mounts. Structure
 * mirrors CheckoutPage's real layout 1:1 so there's no layout shift once
 * the real form and order summary take over.
 */
export default function CheckoutLoading() {
  return (
    <div className="min-h-screen bg-ivory">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <Skeleton className="h-4 w-28 mb-6" />
        <Skeleton className="h-8 lg:h-9 w-40 mb-8" />

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left: form */}
          <div className="lg:col-span-2 space-y-8 min-w-0">
            {/* Contact & Shipping */}
            <div className="bg-white rounded-2xl border border-border/50 p-6">
              <Skeleton className="h-5 w-44 mb-5" />
              <div className="grid sm:grid-cols-2 gap-4">
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
              </div>
              <Skeleton className="h-16 rounded-lg mt-4" />
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
              </div>
              <Skeleton className="h-20 rounded-lg mt-4" />
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
              </div>
            </div>

            {/* Order Notes */}
            <div className="bg-white rounded-2xl border border-border/50 p-6">
              <Skeleton className="h-5 w-32 mb-4" />
              <Skeleton className="h-16 rounded-lg" />
              <Skeleton className="h-4 w-52 mt-4" />
            </div>

            {/* Payment Method */}
            <div className="bg-white rounded-2xl border border-border/50 p-6">
              <Skeleton className="h-5 w-36 mb-4" />
              <div className="grid sm:grid-cols-2 gap-3">
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
            </div>
          </div>

          {/* Right: Order Summary */}
          <div className="min-w-0">
            <div className="sticky top-36 bg-white rounded-2xl border border-border/50 p-6">
              <Skeleton className="h-5 w-32 mb-4" />
              <div className="space-y-3 mb-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="w-12 h-12 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-4/5" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                    <Skeleton className="h-3.5 w-12 shrink-0" />
                  </div>
                ))}
              </div>
              <div className="space-y-2.5 pt-4 border-t border-border/50">
                <div className="flex justify-between">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-3.5 w-14" />
                </div>
                <div className="flex justify-between">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-3.5 w-14" />
                </div>
                <div className="flex justify-between pt-2 border-t border-border/50">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
              <Skeleton className="h-12 rounded-full w-full mt-6" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
