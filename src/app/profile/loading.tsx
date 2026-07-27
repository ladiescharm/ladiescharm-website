import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /profile — profile/layout.tsx keeps the
 * sidebar mounted across navigation, so this Suspense fallback only needs
 * to cover the content pane, and it renders instantly the moment a tab is
 * clicked instead of leaving the pane looking frozen while the page's data
 * loads. Structure mirrors ProfileOverviewPage's real layout 1:1.
 */
export default function ProfileOverviewLoading() {
  return (
    <div className="space-y-10">
      {/* Heading */}
      <div className="border-b border-border pb-6">
        <Skeleton className="h-5 w-40 mb-2" />
        <Skeleton className="h-4 w-56" />
      </div>

      {/* Account details */}
      <div className="space-y-4">
        <Skeleton className="h-3 w-16" />
        <div className="space-y-3">
          <div className="flex gap-4">
            <Skeleton className="h-4 w-28 shrink-0" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="flex gap-4">
            <Skeleton className="h-4 w-28 shrink-0" />
            <Skeleton className="h-4 w-52" />
          </div>
        </div>
        <Skeleton className="h-3 w-24 mt-1" />
      </div>

      {/* Recent orders */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3 w-16" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex justify-between items-center py-4">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-28" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
