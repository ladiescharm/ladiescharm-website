import { Skeleton } from "@/components/ui/skeleton";

// Minimal fallback for /product/[slug]: breadcrumb bar + gallery/details split.
export default function ProductLoading() {
  return (
    <div className="min-h-screen bg-background" aria-busy="true">
      <div className="bg-secondary/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Skeleton className="h-3 w-48" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-12 grid gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-16">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-7 w-32" />
          <div className="space-y-2 pt-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl mt-4" />
        </div>
      </div>
    </div>
  );
}
