import { cookies } from "next/headers";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminSidebarContent } from "./AdminSidebarContent";
import { MobileAdminNav } from "./MobileAdminNav";
import { notFound } from "next/navigation";
import { AdminHeaderProvider } from "@/components/admin/page-header";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    notFound();
  }

  return (
    <TooltipProvider>
      <div className="flex h-dvh overflow-hidden bg-background">
        {/* Desktop sidebar */}
        <aside className="hidden md:flex h-full w-56 shrink-0 flex-col overflow-hidden border-r border-border bg-background">
          <AdminSidebarContent />
        </aside>

        {/* Mobile top bar */}
        <div className="md:hidden fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-2.5 border-b border-border bg-background px-4">
          <MobileAdminNav />
          <Link href="/" className="font-logo font-semibold text-foreground transition-opacity hover:opacity-80">
            Ladies<span className="text-primary"> Charm</span>
          </Link>
          <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">Admin</span>
          <div id="admin-mobile-assistant-slot" className="ml-auto flex items-center" />
        </div>

        {/* Main content — pt-14 clears the fixed mobile bar */}
        <main className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-clip bg-muted/15 pt-14 md:pt-0">
          <AdminHeaderProvider>{children}</AdminHeaderProvider>
        </main>
      </div>
    </TooltipProvider>
  );
}
