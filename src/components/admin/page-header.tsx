import type { ReactNode } from "react";

// Header bar styled exactly like /admin/products: full-width bar, bottom
// border, h-20. Parents should be full-bleed (no max-w / gutters on the page).
export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between shrink-0 gap-4 border-b border-border bg-background px-6 h-20">
      <div>
        <h1 className="text-xl font-semibold text-foreground mb-1">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}