import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import { DarkModeToggle } from "@/components/layout/DarkModeToggle";

const statusConfig: Record<string, { label: string; className: string }> = {
  confirmed: { label: "Confirmed", className: "text-blue-700 bg-blue-50 border border-blue-200 dark:text-blue-300 dark:bg-blue-500/15 dark:border-blue-500/30" },
  processing: { label: "Processing", className: "text-purple-700 bg-purple-50 border border-purple-200 dark:text-purple-300 dark:bg-purple-500/15 dark:border-purple-500/30" },
  shipped: { label: "Shipped", className: "text-indigo-700 bg-indigo-50 border border-indigo-200 dark:text-indigo-300 dark:bg-indigo-500/15 dark:border-indigo-500/30" },
  delivered: { label: "Delivered", className: "text-green-700 bg-green-50 border border-green-200 dark:text-green-300 dark:bg-green-500/15 dark:border-green-500/30" },
  cancelled: { label: "Cancelled", className: "text-red-700 bg-red-50 border border-red-200 dark:text-red-300 dark:bg-red-500/15 dark:border-red-500/30" },
};

export default async function ProfileOverviewPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch recent orders for the logged-in user
  const { data: orders } = await supabase
    .from("orders")
    .select("id, order_number, total, status, payment_method, created_at")
    .eq("customer_id", user?.id ?? "")
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5);

  const recentOrders = orders ?? [];

  // Collected discount codes (RLS-gated to this user)
  const { data: collected } = await supabase
    .from("user_discounts")
    .select("code, collected_at")
    .order("collected_at", { ascending: false });

  return (
    <div className="space-y-10">
      {/* Heading */}
      <div className="border-b border-border pb-6">
        <h1 className="text-lg font-semibold text-foreground mb-0.5">Account Overview</h1>
        <p className="text-sm text-muted-foreground">Welcome back, {user?.user_metadata?.full_name?.split(" ")[0] ?? "there"}.</p>
      </div>

      {/* Account details */}
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Details</h2>
        <dl className="space-y-3">
          <div className="flex gap-4 text-sm">
            <dt className="w-28 text-muted-foreground shrink-0">Name</dt>
            <dd className="text-foreground">{user?.user_metadata?.full_name ?? "—"}</dd>
          </div>
          <div className="flex gap-4 text-sm">
            <dt className="w-28 text-muted-foreground shrink-0">Email</dt>
            <dd className="text-foreground">{user?.email}</dd>
          </div>
        </dl>
        <Link href="/profile/edit" className="inline-block text-xs text-primary hover:text-primary/80 underline underline-offset-2 transition-colors mt-1">
          Edit profile →
        </Link>
      </div>

      {/* Appearance */}
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Appearance</h2>
        <div className="rounded-md border border-border/50 p-4">
          <DarkModeToggle />
        </div>
      </div>

      {/* Collected discount codes */}
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Collected Discounts</h2>
        {collected && collected.length > 0 ? (
          <div className="divide-y divide-border">
            {collected.map((d: { code: string; collected_at: string }) => (
              <div key={d.code} className="flex justify-between items-center py-4">
                <span className="font-mono text-sm font-semibold text-foreground tracking-widest">
                  {d.code}
                </span>
                <span className="text-xs text-muted-foreground">
                  Collected {new Date(d.collected_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No discount codes collected yet.</p>
        )}
      </div>

      {/* Recent orders */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent Orders</h2>
          {recentOrders.length > 0 && (
            <Link href="/profile/orders" className="text-xs text-primary hover:text-primary/80 underline underline-offset-2 transition-colors">
              View all →
            </Link>
          )}
        </div>
        {recentOrders.length > 0 ? (
          <div className="divide-y divide-border">
            {recentOrders.map((order: any) => {
              const s = statusConfig[order.status] ?? { label: order.status, className: "text-muted-foreground bg-muted" };
              return (
                <div key={order.id} className="flex justify-between items-center py-4">
                  <div>
                    <p className="text-sm font-medium text-foreground font-mono">#{order.order_number}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(order.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-semibold text-foreground tabular-nums">{formatPrice(order.total)}</p>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${s.className}`}>
                      {s.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-10 text-center">
            <ShoppingBag className="w-7 h-7 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No orders yet.</p>
            <Link href="/" className="text-xs text-primary hover:text-primary/80 underline underline-offset-2 transition-colors mt-2 inline-block">
              Start shopping →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
