import { cn } from "cn";
import type { ComponentProps } from "react";

/**
 * The circular/pill marker the admin drags onto a shared photo and the
 * storefront overlays on it. Auto-width (no fixed size / overflow clip) so
 * longer labels stay readable. Extra props (handlers, style) go on the span.
 */
export function TagChip({
  label,
  className = "",
  ...props
}: Omit<ComponentProps<"span">, "children"> & { label: string; }) {
  return (
    <span
      {...props}
      className={cn(
        "absolute flex items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1.5 text-center font-heading text-xs font-semibold sm:text-sm border-accent-foreground bg-accent text-accent-foreground",
        className)}
    >
      {label}
    </span>
  );
}
