"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AdminSidebarContent } from "./AdminSidebarContent";

/** Hamburger + slide-in drawer with the admin nav (mobile only). */
export function MobileAdminNav({ userEmail }: { userEmail: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open admin menu"
          className="p-1.5 -ml-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 p-0 gap-0 flex flex-col">
        <SheetTitle className="sr-only">Admin navigation</SheetTitle>
        <AdminSidebarContent userEmail={userEmail} />
      </SheetContent>
    </Sheet>
  );
}
