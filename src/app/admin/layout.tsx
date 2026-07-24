import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { LayoutDashboard, Package, FolderTree, LogOut, Tag, Star, ShoppingCart, ShoppingBag, Settings } from "lucide-react";
import { LadiesCharmLogo } from "@/components/svg/LadiesCharmLogo";
import { logout } from "@/app/(auth)/actions";

const navLinks = [
  {
    title: "Main", links: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    ]
  },
  {
    title: "Manage Store", links: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
      { href: "/admin/products", label: "Products", icon: Package },
      { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/discounts", label: "Discounts", icon: Tag },]
  },
  {
    title: "Manage Users", links: [
      { href: "/admin/carts", label: "Carts", icon: ShoppingCart },
      { href: "/admin/reviews", label: "Reviews", icon: Star },
    ]
  },
  {
    title: "Configuration", links: [
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ]
  }
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    redirect("/");
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-border bg-background">
        {/* Logo */}
        <div className="px-6 py-6 border-b border-border">
          <div className="flex items-center gap-2">
            <LadiesCharmLogo className="w-6 h-6 text-primary" />
            <span className="font-logo text-lg text-foreground leading-none">Ladies Charm</span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1.5 uppercase tracking-[0.15em] pl-0.5">Admin</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {navLinks.map(({ title, links }) => (
            <div key={title}>
              <p className="px-3 mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
                {title}
              </p>
              <div className="space-y-0.5">
                {links.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="mt-auto px-4 py-4 border-t border-border bg-background/95">
          <p className="text-[11px] text-muted-foreground truncate px-2 mb-2">{user.email}</p>
          <form action={logout}>
            <button
              type="submit"
              className="flex items-center gap-2.5 w-full px-2 py-2 text-sm text-muted-foreground hover:text-destructive transition-colors rounded-md hover:bg-destructive/5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto bg-muted/15">
        {children}
      </main>
    </div>
  );
}
