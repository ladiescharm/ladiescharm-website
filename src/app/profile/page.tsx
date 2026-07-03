import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";

export default async function ProfileOverviewPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const orders: any[] = [];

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

      {/* Recent orders */}
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent Orders</h2>
        {orders.length > 0 ? (
          <div className="divide-y divide-border">
            {orders.map((order: any) => (
              <div key={order.id} className="flex justify-between items-center py-4">
                <div>
                  <p className="text-sm font-medium text-foreground">#{order.order_number}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{new Date(order.created_at).toLocaleDateString()}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-foreground">Rs. {order.total.toLocaleString()}</p>
                  <span className="text-xs text-muted-foreground capitalize">{order.status}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center">
            <ShoppingBag className="w-7 h-7 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No orders yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
