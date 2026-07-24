import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /product/[slug] — Next.js renders this
 * instantly via an automatic Suspense boundary the moment navigation
 * starts, instead of leaving the browser looking frozen while
 * ProductPage's server-side data fetching (product + related products +
 * reviews + categories, several sequential/parallel awaits) resolves.
 * Structure intentionally mirrors ProductClient's real layout 1:1 so
 * there's no layout shift when the actual content swaps in.
 */
export default function ProductLoading() {
  return (
    <div className="min-h-screen bg-ivory pb-36 lg:pb-0">
      {/* Breadcrumb */}
      <div className="bg-champagne/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Skeleton className="h-3 w-56" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-12">
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-16">
          {/* Left: gallery */}
          <div className="min-w-0">
            <Skeleton className="rounded-2xl aspect-4/3 sm:aspect-square w-full" />
            {/* Thumbnails */}
            <div className="flex items-start gap-1 sm:gap-2 mt-3 sm:mt-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton
                  key={i}
                  className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg mt-1.5"
                />
              ))}
            </div>
          </div>

          {/* Right: details */}
          <div className="flex flex-col">
            <div>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 lg:h-8 w-4/5 mt-3" />
              <div className="flex items-center gap-3 mt-4">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
              <div className="space-y-2 mt-4">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            </div>

            {/* Customization options */}
            <div className="space-y-5 mt-6">
              <Skeleton className="h-3 w-40" />
              <div>
                <Skeleton className="h-3.5 w-16 mb-2" />
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 w-16 rounded-lg" />
                  ))}
                </div>
              </div>
              <div>
                <Skeleton className="h-3.5 w-16 mb-2" />
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 w-14 rounded-lg" />
                  ))}
                </div>
              </div>
            </div>

            {/* Quantity + Add to cart (desktop) */}
            <div className="hidden lg:flex items-center gap-4 mt-6">
              <Skeleton className="h-10 w-32 rounded-lg" />
              <Skeleton className="h-10 flex-1 rounded-lg" />
            </div>

            {/* Trust signals */}
            <div className="grid grid-cols-3 gap-3 mt-8">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>

            {/* Dimensions */}
            <Skeleton className="h-16 rounded-xl mt-6" />
          </div>
        </div>

        {/* Reviews */}
        <div className="mt-16 lg:mt-24">
          <Skeleton className="h-6 w-40 mb-6" />
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>

        {/* Related products */}
        <div className="mt-16 lg:mt-24">
          <Skeleton className="h-7 w-56 mb-8" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="aspect-square rounded-2xl mb-3" />
                <Skeleton className="h-3.5 w-4/5 mb-2" />
                <Skeleton className="h-3.5 w-1/3" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky mobile bottom bar */}
      <div className="lg:hidden fixed bottom-16 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border/50 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24 rounded-lg shrink-0" />
          <Skeleton className="h-9 flex-1 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
