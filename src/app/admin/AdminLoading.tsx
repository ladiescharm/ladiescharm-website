// Shared loading fallbacks for admin route segments — shown instantly on
// navigation while the server component fetches (Suspense streaming).

function Line({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-muted ${className}`} />;
}

export function AdminLoading({ variant = "table" }: { variant?: "table" | "dashboard" | "form" }) {
  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-6xl mx-auto" aria-busy="true" aria-label="Loading">
      {/* page header */}
      <div className="mb-8">
        <Line className="h-6 w-48 mb-2" />
        <Line className="h-4 w-72" />
      </div>

      {variant === "dashboard" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-lg border border-border bg-card p-5 space-y-3">
                <Line className="h-3 w-24" />
                <Line className="h-7 w-16" />
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            <Line className="h-4 w-32 mb-4" />
            {[0, 1, 2, 3, 4].map((i) => (
              <Line key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
      )}

      {variant === "form" && (
        <div className="space-y-5 max-w-2xl">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <Line className="h-3 w-28" />
              <Line className="h-10 w-full" />
            </div>
          ))}
          <Line className="h-10 w-32 mt-6" />
        </div>
      )}

      {variant === "table" && (
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <div className="flex gap-4 px-4 py-3 border-b border-border bg-muted/40">
            {[0, 1, 2, 3, 4].map((i) => (
              <Line key={i} className="h-3 flex-1" />
            ))}
          </div>
          {[0, 1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="flex gap-4 items-center px-4 py-3.5 border-b border-border/60 last:border-0">
              <Line className="h-10 w-10 rounded-md shrink-0" />
              <Line className="h-3 flex-[2]" />
              <Line className="h-3 flex-1" />
              <Line className="h-3 flex-1" />
              <Line className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
