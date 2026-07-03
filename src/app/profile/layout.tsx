import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { User, Settings, Lock, Bell, LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { logout } from "@/app/(auth)/actions";

const navLinks = [
  { href: "/profile", label: "Overview", icon: User },
  { href: "/profile/edit", label: "Edit Profile", icon: Settings },
  { href: "/profile/security", label: "Password", icon: Lock },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
];

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login?redirect=/profile");

  const initials = user.user_metadata?.full_name
    ?.split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("") ?? user.email?.[0]?.toUpperCase();

  return (
    <div className="max-w-5xl mx-auto px-6 py-14">
      <div className="flex gap-16">
        {/* Sidebar */}
        <aside className="w-48 shrink-0">
          {/* Avatar + name */}
          <div className="mb-8">
            <Avatar className="h-12 w-12 mb-3">
              <AvatarImage src={user.user_metadata?.avatar_url} />
              <AvatarFallback className="bg-muted text-foreground text-sm font-medium">
                {initials}
              </AvatarFallback>
            </Avatar>
            <p className="font-medium text-foreground text-sm leading-tight">
              {user.user_metadata?.full_name ?? "My Account"}
            </p>
            <p className="text-xs text-muted-foreground truncate mt-0.5">{user.email}</p>
          </div>

          {/* Nav */}
          <nav className="space-y-0.5">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2.5 px-2 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-md hover:bg-muted"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </Link>
            ))}
            <form action={logout} className="pt-2">
              <button
                type="submit"
                className="flex items-center gap-2.5 px-2 py-2 text-sm text-muted-foreground hover:text-destructive transition-colors rounded-md hover:bg-destructive/5 w-full text-left"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                Sign out
              </button>
            </form>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
