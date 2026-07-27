import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /profile/notifications — shown instantly while
 * switching to this tab, mirroring the real notification-toggles layout.
 */
export default function ProfileNotificationsLoading() {
  return (
    <div className="space-y-8 max-w-md">
      <div className="border-b border-border pb-6">
        <Skeleton className="h-5 w-36 mb-2" />
        <Skeleton className="h-4 w-56" />
      </div>

      <div className="space-y-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
