import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /category/[slug] and /category/all — Next.js
 * renders this instantly (via an automatic Suspense boundary) the moment
 * navigation starts, instead of leaving the browser looking frozen while
 * CategoryPage's server-side data fetching (category + subcategories +
 * per-category product queries, all sequential awaits) resolves.
 * Structure intentionally mirrors page.tsx's real layout 1:1 so there's no
 * layout shift when the actual content swaps in.
 */
export default function CategoryLoading() {
  return (
    <div className="min-h-screen bg-ivory">
      {/* Breadcrumb */}
      <div className="bg-champagne/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Skeleton className="h-3 w-40" />
        </div>
      </div>

      {/* Category header */}
      <div className="bg-linear-to-r from-blush via-champagne to-blush">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 flex flex-col items-center">
          <Skeleton className="h-8 lg:h-10 w-56 lg:w-72 bg-white/50" />
          <Skeleton className="h-4 w-72 mt-4 bg-white/40" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar */}
          <aside className="lg:w-56 shrink-0 hidden lg:block">
            <div className="space-y-6">
              <div>
                <Skeleton className="h-3 w-24 mb-3" />
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full rounded-lg" />
                  ))}
                </div>
              </div>
              <div>
                <Skeleton className="h-3 w-24 mb-3" />
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full rounded-lg" />
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Products grid */}
          <div className="flex-1 min-w-0">
            {/* Toolbar */}
            <div className="h-10 rounded-lg border border-border/60 bg-white shadow-sm mb-6">
              <Skeleton className="h-full w-full rounded-lg bg-champagne/30" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i}>
                  <Skeleton className="aspect-square rounded-2xl mb-3" />
                  <Skeleton className="h-3.5 w-4/5 mb-2" />
                  <Skeleton className="h-3.5 w-1/3" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
