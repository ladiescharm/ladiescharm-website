"use client";

import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "cn";

/**
 * Dark-mode switch for /admin (persisted via next-themes localStorage).
 * Icon/label swap is driven purely by the `.dark` class on <html> so SSR
 * output matches the first client render — no mounted-state dance needed.
 *
 * Forwards props so it can sit under a shadcn `asChild` slot (e.g.
 * SidebarMenuButton) and pick up that component's styling.
 */
export function ThemeToggle({ className, ...props }: React.ComponentProps<"button">) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle dark mode"
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground hover:bg-muted",
        className,
      )}
      {...props}
    >
      <Sun className="w-3.5 h-3.5 hidden dark:block" />
      <Moon className="w-3.5 h-3.5 block dark:hidden" />
      <span className="hidden dark:inline">Light mode</span>
      <span className="inline dark:hidden">Dark mode</span>
    </button>
  );
}
