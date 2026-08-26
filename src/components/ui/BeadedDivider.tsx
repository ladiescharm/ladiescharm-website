import { cn } from "@/lib/utils";

interface BeadedDividerProps {
  className?: string;
  count?: number;
  dotSize?: "sm" | "md" | "lg";
}

const sizes = {
  sm: "w-1.5 h-1.5",
  md: "w-2 h-2",
  lg: "w-2.5 h-2.5",
};

export function BeadedDivider({
  className,
  count = 7,
  dotSize = "md",
}: BeadedDividerProps) {
  return (
    <div
      className={cn("flex items-center justify-center gap-2.5", className)}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "rounded-full bg-rose-petal/30",
            sizes[dotSize],
            i === Math.floor(count / 2) && "bg-rose-petal/60"
          )}
        />
      ))}
    </div>
  );
}
