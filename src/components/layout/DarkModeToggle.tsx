"use client";

import { useTheme } from "next-themes";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/** Storefront dark-mode switch, tucked into /profile (no global header toggle). */
export function DarkModeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor="dark-mode" className="font-semibold text-foreground">
          Dark mode
        </Label>
        <p className="text-sm text-muted-foreground">
          Switch between light and dark appearance.
        </p>
      </div>
      <Switch
        id="dark-mode"
        checked={dark}
        onCheckedChange={() => setTheme(dark ? "light" : "dark")}
      />
    </div>
  );
}