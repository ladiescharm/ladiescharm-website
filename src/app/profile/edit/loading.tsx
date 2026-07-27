import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /profile/edit — shown instantly while
 * switching to this tab, mirroring the real profile-edit form layout.
 */
export default function ProfileEditLoading() {
  return (
    <div className="space-y-8 max-w-md">
      <div className="border-b border-border pb-6">
        <Skeleton className="h-5 w-32 mb-2" />
        <Skeleton className="h-4 w-52" />
      </div>

      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <Skeleton className="h-10 w-28 rounded-full mt-2" />
      </div>
    </div>
  );
}
