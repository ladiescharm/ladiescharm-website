import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import Link from "next/link";
import { User, Settings, Lock, Bell, LogOut, ShoppingBag, MapPin, LogIn, UserPlus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Button } from "@/components/ui/button";

const navLinks = [
  { href: "/profile", label: "Overview", icon: User },
  { href: "/profile/orders", label: "Orders", icon: ShoppingBag },
  { href: "/profile/addresses", label: "Addresses", icon: MapPin },
  { href: "/profile/edit", label: "Edit Profile", icon: Settings },
  { href: "/profile/security", label: "Password", icon: Lock },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
];

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  // The cart flow signs shoppers into an anonymous Supabase session (see
  // CartProvider) purely so RLS has an auth.uid() to key off — that's not a
  // real account. Anonymous (or absent) sessions are welcome to visit /profile
  // but see a sign-in prompt instead of the account area.
  if (!user || user.is_anonymous) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <User className="h-7 w-7 text-muted-foreground" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">Your account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to view your orders, addresses and account details.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Button asChild size="lg" className="w-full">
              <Link href="/login?redirect=/profile">
                <LogIn className="mr-2 h-4 w-4" />
                Sign in
              </Link>
            </Button>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              <UserPlus className="h-4 w-4" />
              Create account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const initials = user.user_metadata?.full_name
    ?.split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("") ?? user.email?.[0]?.toUpperCase();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-16">
        {/* Sidebar */}
        <aside className="w-full shrink-0 lg:w-48">
          {/* Avatar + name */}
          <div className="mb-4 flex items-center gap-3 lg:mb-8 lg:block">
            <Avatar className="h-11 w-11 shrink-0 lg:h-12 lg:w-12 lg:mb-3">
              <AvatarImage src={user.user_metadata?.avatar_url} />
              <AvatarFallback className="bg-muted text-foreground text-sm font-medium">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="font-medium text-foreground text-sm leading-tight truncate">
                {user.user_metadata?.full_name ?? "My Account"}
              </p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{user.email}</p>
            </div>
          </div>

          {/* Nav */}
          <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 scrollbar-none sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-col lg:gap-0.5 lg:space-y-0.5 lg:overflow-visible lg:px-0 lg:pb-0">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:shrink lg:px-2"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </Link>
            ))}
            <div className="shrink-0 lg:pt-2">
              <LogoutButton className="flex w-full shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-destructive/5 hover:text-destructive lg:px-2">
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                Sign out
              </LogoutButton>
            </div>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
