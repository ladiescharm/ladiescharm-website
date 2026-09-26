"use client";

import { AdminNavLink } from "./AdminNavLink";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  LogOut,
  Tag,
  Star,
  ShoppingCart,
  ShoppingBag,
  Settings,
  Store,
  FlaskConical,
} from "lucide-react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

const adminNavLinks = [
  {
    title: "Main",
    links: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Orders",
    links: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
      { href: "/admin/stalls", label: "Live Stall Order", icon: Store },
    ],
  },
  {
    title: "Manage Store",
    links: [
      { href: "/admin/products", label: "Products", icon: Package },
      { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/discounts", label: "Discounts", icon: Tag },
    ],
  },
  {
    title: "Manage Users",
    links: [
      { href: "/admin/carts", label: "Carts", icon: ShoppingCart },
      { href: "/admin/reviews", label: "Reviews", icon: Star },
    ],
  },
  {
    title: "Configuration",
    links: [
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/playground", label: "Playground", icon: FlaskConical },
    ],
  },
];

/** Logo + nav + footer (theme toggle / sign out). Used by desktop aside AND the mobile drawer. */
export function AdminSidebarContent() {
  return (
    <>
      {/* Header */}
      <div className="px-6 h-20 border-b border-border flex items-center justify-between">
        <div>
          <Link href="/" className="inline-block">
            <span className="font-logo text-xl font-semibold text-foreground">
              Ladies<span className="text-primary"> Charm</span>
            </span>
          </Link>
          <p className="text-[10px] text-muted-foreground mt-1.5 uppercase tracking-[0.15em] pl-0.5">Admin</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {adminNavLinks.map(({ title, links }) => (
          <div key={title}>
            <p className="px-3 mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
              {title}
            </p>
            <div className="space-y-0.5">
              {links.map(({ href, label, icon: Icon }) => (
                <AdminNavLink key={href} href={href} label={label} icon={Icon} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="mt-auto px-4 py-4 border-t border-border bg-background/95">
        <Link
          href="/"
          target="_blank"
          rel="noopener"
          className="flex items-center gap-2.5 w-full px-2 py-2 mb-2 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-md hover:bg-muted"
        >
          <Store className="w-3.5 h-3.5" />
          Go to Store
        </Link>
        <div className="mb-1">
          <ThemeToggle />
        </div>
        <LogoutButton className="flex items-center gap-2.5 w-full px-2 py-2 text-sm text-muted-foreground hover:text-destructive transition-colors rounded-md hover:bg-destructive/5">
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </LogoutButton>
      </div>
    </>
  );
}
