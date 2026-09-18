import { Skeleton } from "@/components/ui/skeleton";

// Shared loading fallbacks for admin route segments — each variant mirrors
// its page's real layout (full-bleed table pages, dashboard, centered form)
// using the shadcn Skeleton primitive.

export function AdminLoading({ variant = "table" }: { variant?: "table" | "dashboard" | "form" }) {
  if (variant === "dashboard") {
    return (
      <div className="flex min-h-dvh flex-col" aria-busy="true">
        <div className="shrink-0 border-b border-border bg-background px-6 h-20 flex items-center">
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-72" />
          </div>
        </div>
        <div className="px-6 py-8 md:px-8 space-y-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-10 gap-y-8">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-8 w-16" />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div className="flex min-h-dvh flex-col" aria-busy="true">
        <div className="shrink-0 border-b border-border bg-background px-6 h-20 flex items-center">
          <div className="space-y-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3 w-72" />
          </div>
        </div>
        <div className="px-6 py-8 md:px-8 space-y-6">
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-20 rounded-md" />
          </div>
          <div className="space-y-5 max-w-xl pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid grid-cols-[200px_1fr] gap-6 items-center">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-9 w-full rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // table — matches the full-bleed grid pages (products/categories/discounts/orders/...)
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-dvh flex-col" aria-busy="true">
      <div className="shrink-0 border-b border-border bg-background px-6 h-20 flex items-center">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3 w-72" />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 px-4 py-3 md:px-6 shrink-0">
        <Skeleton className="h-8 w-24 rounded-md" />
        <Skeleton className="h-8 w-16 rounded-md" />
        <Skeleton className="h-8 w-16 rounded-md" />
      </div>
      <div className="flex-1 min-h-0 border-t border-border overflow-hidden">
        {Array.from({ length: 11 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-6 h-[52px] border-b border-border/60">
            <Skeleton className="h-3 flex-[2] max-w-xs" />
            <Skeleton className="h-3 flex-1 hidden sm:block" />
            <Skeleton className="h-3 flex-1 hidden md:block" />
            <Skeleton className="h-5 w-16 rounded-full ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
