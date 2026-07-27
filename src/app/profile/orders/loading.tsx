import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /profile/orders. Mirrors OrdersClient's real
 * layout (tab strip, search bar, order cards) so switching to this tab
 * shows instant feedback instead of a frozen pane while orders load.
 */
export default function ProfileOrdersLoading() {
  return (
    <div className="space-y-6">
      {/* Controls: tabs + search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-20 rounded-md shrink-0" />
          ))}
        </div>
        <Skeleton className="h-9 w-full sm:w-56 rounded-md" />
      </div>

      {/* Order cards */}
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-border/50 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-px w-full" />
            <div className="flex items-center gap-3">
              <Skeleton className="w-14 h-14 rounded-lg shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-3/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-16 shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
