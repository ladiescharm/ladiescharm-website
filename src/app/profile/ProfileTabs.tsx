"use client";

import { usePathname, useRouter } from "next/navigation";
import { User, Settings, Lock, Bell, LogOut, ShoppingBag, MapPin } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoutButton } from "@/components/auth/LogoutButton";

const navLinks = [
  { href: "/profile", label: "Overview", icon: User },
  { href: "/profile/orders", label: "Orders", icon: ShoppingBag },
  { href: "/profile/addresses", label: "Addresses", icon: MapPin },
  { href: "/profile/edit", label: "Edit Profile", icon: Settings },
  { href: "/profile/security", label: "Password", icon: Lock },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
];

export default function ProfileTabs() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Tabs orientation="vertical" value={pathname} onValueChange={router.push}>
      <TabsList variant="line" className="h-fit w-full flex-col items-stretch gap-0.5">
        {navLinks.map(({ href, label, icon: Icon }) => (
          <TabsTrigger
            key={href}
            value={href}
            className="justify-start px-3 py-2 after:-left-1! after:right-auto!"
          >
            <Icon />
            {label}
          </TabsTrigger>
        ))}
        <LogoutButton className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-destructive/5 hover:text-destructive">
          <LogOut className="size-4" />
          Sign out
        </LogoutButton>
      </TabsList>
    </Tabs>
  );
}