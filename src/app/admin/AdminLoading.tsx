import { Skeleton } from "@/components/ui/skeleton";
import { AdminPageHeader } from "@/components/admin/page-header";

/**
 * Header placeholder. A span, not <Skeleton> — the title/subtitle render
 * inside <h1>/<p>, which take phrasing content only, and <Skeleton> is a
 * <div>. Matching Skeleton's look keeps the loading bar indistinguishable.
 */
function Bar({ className }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-pulse rounded-md bg-muted ${className ?? ""}`}
    />
  );
}

/**
 * Fallback for a loading admin page. Renders inside the layout's shell, so it
 * must not add a header bar of its own (the layout already renders one) or size
 * itself to the viewport — the shell owns the height. The header lines go
 * through AdminPageHeader as placeholders so they land in that real bar.
 */
export function AdminLoading() {
  return (
    <div className="flex min-h-full flex-col" aria-busy="true">
      <AdminPageHeader
        title={<Bar className="h-5 w-44" />}
        subtitle={<Bar className="h-3 w-72" />}
      />
      <div className="px-6 py-8 md:px-8 space-y-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}
