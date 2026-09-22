import { Skeleton } from "@/components/ui/skeleton";

export function AdminLoading() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true">
      <div className="shrink-0 border-b border-border bg-background px-6 h-20 flex items-center">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3 w-72" />
        </div>
      </div>
      <div className="px-6 py-8 md:px-8 space-y-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}
