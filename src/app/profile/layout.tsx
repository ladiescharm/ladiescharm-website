import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import Link from "next/link";
import { User, LogIn, UserPlus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import ProfileTabs from "./ProfileTabs";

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
          <ProfileTabs />
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
