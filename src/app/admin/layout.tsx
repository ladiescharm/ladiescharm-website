import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebarContent } from "./AdminSidebarContent";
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

  // The sidebar's account card renders server-known user data — no need for it
  // to refetch the session on the client.
  const admin = {
    name: (user.user_metadata?.full_name as string | undefined) ?? "Admin",
    email: user.email ?? "",
    avatarUrl: user.user_metadata?.avatar_url as string | undefined,
  };

  return (
    <TooltipProvider>
      <SidebarProvider style={{ "--sidebar-width": "14rem" } as React.CSSProperties}>
        {/* Desktop sidebar + mobile drawer, from one tree */}
        <AdminSidebarContent admin={admin} />

        <SidebarInset className="h-dvh overflow-hidden">
          {/* One header per page — the trigger, page name + description, and
              actions all live in AdminHeaderProvider. */}
          <main className="flex-1 min-w-0 overflow-y-auto overflow-x-clip bg-muted/15">
            <AdminHeaderProvider>{children}</AdminHeaderProvider>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
