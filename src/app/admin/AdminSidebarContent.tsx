"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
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
  Sparkles,
  ChevronsUpDown,
  type LucideIcon,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { LadiesCharmLogo } from "@/components/svg/LadiesCharmLogo";

type NavChild = { href: string; label: string };
type NavLink = { href: string; label: string; icon: LucideIcon; children?: NavChild[] };
type NavSection = { title: string; links: NavLink[] };

const adminNavLinks: NavSection[] = [
  {
    title: "Main",
    links: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Orders",
    links: [
      {
        href: "/admin/orders",
        label: "Orders",
        icon: ShoppingBag,
        children: [{ href: "/admin/orders?section=import-sales", label: "Import from Daraz" }],
      },
      { href: "/admin/manual-orders", label: "Manual Order", icon: Sparkles },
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
      {
        href: "/admin/reviews",
        label: "Reviews",
        icon: Star,
        children: [{ href: "/admin/reviews?tab=import", label: "Import from Daraz" }],
      },
    ],
  },
  {
    title: "Configuration",
    links: [
      {
        href: "/admin/settings",
        label: "Settings",
        icon: Settings,
        children: [
          { href: "/admin/settings?tab=general", label: "General" },
          { href: "/admin/settings?tab=shipping", label: "Shipping" },
          { href: "/admin/settings?tab=announcements", label: "Announcements" },
          { href: "/admin/settings?tab=hero", label: "Hero Slides" },
          { href: "/admin/settings?tab=integrations", label: "Integrations" },
        ],
      },
      { href: "/admin/playground", label: "Playground", icon: FlaskConical },
    ],
  },
];

/**
 * True when `pathname` is the page this href points at. An optional
 * `?key=value` tail must match the live query too.
 *
 * A nested route counts as inside its section (/admin/categories/5/edit lights
 * up Categories) — except `/admin`, which every admin path starts with and so
 * must stay exact-match or Dashboard would light up everywhere.
 */
function isHrefActive(href: string, pathname: string, params: URLSearchParams) {
  const [path, query] = href.split("?");
  const inSection =
    path === pathname || (path !== "/admin" && pathname.startsWith(`${path}/`));
  if (!inSection) return false;
  if (!query) return true;
  const [key, value] = query.split("=");
  return params.get(key) === value;
}

function NavTree({ link }: { link: NavLink }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const Icon = link.icon;
  const children = link.children ?? [];
  // Parent stands down while one of its sub-entries is the page you're on.
  // Its own `?query` is only the default child to land on, so match on path
  // alone and let anyChildActive decide the rest.
  const anyChildActive = children.some((c) =>
    isHrefActive(c.href, pathname, searchParams),
  );
  const isActive =
    isHrefActive(link.href.split("?")[0], pathname, searchParams) && !anyChildActive;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={link.label}>
        <Link href={link.href}>
          <Icon />
          <span>{link.label}</span>
        </Link>
      </SidebarMenuButton>
      {children.length > 0 && (
        <SidebarMenuSub>
          {children.map((child) => (
            <SidebarMenuSubItem key={child.href}>
              <SidebarMenuSubButton
                asChild
                isActive={isHrefActive(child.href, pathname, searchParams)}
              >
                <Link href={child.href} className="w-full">
                  {child.label}
                </Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

/** The admin nav. Sidebar renders the desktop panel and the mobile drawer from
 *  this one tree. */
export function AdminSidebarContent({
  admin,
}: {
  admin: { name: string; email: string; avatarUrl?: string };
}) {
  const { isMobile, openMobile, setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Same initials rule as the profile sidebar.
  const initials =
    admin.name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || admin.email.charAt(0).toUpperCase();

  // Menu buttons are plain links, so tapping one navigates without telling the
  // mobile Sheet anything — it would sit on top of the new page. Closing on
  // route change catches every link (nav, "Go to Store", sign out). Tracking the
  // last route always means reopening on a route you've since changed to still
  // opens. Adjusting state during render keeps it to the one pass React already
  // does here, instead of a second render behind a flash of the new page.
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [lastRoute, setLastRoute] = React.useState(routeKey);
  if (lastRoute !== routeKey) {
    setLastRoute(routeKey);
    if (isMobile && openMobile) setOpenMobile(false);
  }

  return (
    // icon: collapsed shows just the icons, the way the shadcn sample does.
    // Sub-entries hide while collapsed (SidebarMenuSub), but the parent row
    // stays a link to its main page, so nothing is stranded — expanding gets
    // you the sub-list. That also means no dropdown-per-parent is needed here.
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Ladies Charm">
              <Link href="/admin">
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg">
                  <LadiesCharmLogo className="size-5" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">Ladies Charm</span>
                  <span className="truncate text-xs text-muted-foreground">Admin</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {adminNavLinks.map(({ title, links }) => (
          <SidebarGroup key={title}>
            <SidebarGroupLabel>{title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {links.map((link) => (
                  <NavTree key={link.href} link={link} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Toggle dark mode">
              <ThemeToggle />
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <Avatar className="size-8 rounded-lg">
                    {admin.avatarUrl && (
                      <AvatarImage src={admin.avatarUrl} alt={admin.name} />
                    )}
                    <AvatarFallback className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{admin.name}</span>
                    <span className="truncate text-xs">{admin.email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="end" className="w-56">
                {/* asChild swaps the item's block-level <div> for a <a>/<button>,
                    which are inline by default and so no longer fill the menu.
                    w-full + justify-start put both back on the item's metrics. */}
                <DropdownMenuItem asChild>
                  <Link href="/" target="_blank" rel="noopener" className="w-full justify-start">
                    <Store />
                    Go to Store
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <LogoutButton className="w-full justify-start">
                    <LogOut />
                    Sign out
                  </LogoutButton>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
