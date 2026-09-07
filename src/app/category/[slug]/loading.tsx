import { Skeleton } from "@/components/ui/skeleton";

// Minimal fallback for /category/[slug]: breadcrumb, banner, sidebar + card grid.
export default function CategoryLoading() {
  return (
    <div className="min-h-screen bg-background" aria-busy="true">
      <div className="bg-secondary/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Skeleton className="h-3 w-40" />
        </div>
      </div>

      <div className="bg-linear-to-r from-muted via-secondary to-muted">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 flex flex-col items-center gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-3 w-96 max-w-full" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col lg:flex-row gap-8">
        <div className="hidden lg:block lg:w-64 shrink-0 space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
        <div className="flex-1 min-w-0 space-y-6">
          <Skeleton className="h-10 w-full rounded-lg" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
             {Array.from({ length: 9 }).map((_, i) => (
               <div key={i} className="space-y-2">
                 <Skeleton className="aspect-[4/5] w-full rounded-xl" />
                 <Skeleton className="h-2.5 w-1/3" />
                 <Skeleton className="h-3.5 w-3/4" />
                 <Skeleton className="h-3 w-1/2" />
                 <Skeleton className="h-2.5 w-2/5" />
               </div>
             ))}
          </div>
        </div>
      </div>
    </div>
  );
}
