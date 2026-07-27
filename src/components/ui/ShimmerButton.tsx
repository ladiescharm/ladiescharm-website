import { cn } from "@/lib/utils";

interface ShimmerButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  size?: "default" | "lg" | "sm";
}

export function ShimmerButton({
  children,
  className,
  size = "default",
  ...props
}: ShimmerButtonProps) {
  return (
    <button
      className={cn(
        "shimmer-btn relative inline-flex items-center justify-center rounded-full bg-rose-petal text-white font-medium transition-all duration-300 hover:bg-velvet hover:shadow-lg hover:shadow-rose-petal/25 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none disabled:active:scale-100",
        size === "sm" && "px-5 py-2 text-sm",
        size === "default" && "px-7 py-3 text-sm",
        size === "lg" && "px-9 py-4 text-base",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
