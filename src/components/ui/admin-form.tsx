import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";

/** Empty/placeholder state for admin forms — icon, message, optional action. */
function EmptyState({
  icon: Icon,
  message,
  actionLabel,
  onAction,
}: {
  icon: ComponentType<{ className?: string }>;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/10 py-8 text-center">
      <Icon className="h-5 w-5 text-muted-foreground/60" />
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="text-xs font-medium text-primary hover:text-primary/80">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Section header for admin forms — optional icon, hint, and right-aligned action. */
function SectionHeading({
  title,
  hint,
  icon: Icon,
  action,
}: {
  title: string;
  hint?: string;
  icon?: ComponentType<{ className?: string }>;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-4 border-b border-border mb-6">
      <div className="flex items-start gap-2.5">
        {Icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary mt-0.5">
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
          {hint && <p className="text-xs text-muted-foreground mt-1 normal-case tracking-normal">{hint}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Label + control row for admin forms. Two columns on sm+; stacks the label
 * above the control on mobile. `stacked` keeps that stacked layout at every
 * size (used by full-width blocks like option groups and variant tables).
 */
function Field({
  label,
  hint,
  children,
  stacked = false,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  stacked?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "py-4 border-b border-border last:border-0",
        stacked
          ? "flex flex-col gap-3"
          : "grid grid-cols-1 items-start gap-2 sm:grid-cols-[200px_1fr] sm:gap-6",
        className
      )}
    >
      <div className={stacked ? "w-full" : ""}>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className={cn("min-w-0", stacked ? "w-full" : "")}>{children}</div>
    </div>
  );
}

export { EmptyState, Field, SectionHeading };