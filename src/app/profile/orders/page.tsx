import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { OrdersClient, type CustomerOrderRow } from "./OrdersClient";

export default async function OrdersPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const { data: orders } = await supabase
    .from("orders")
    .select(
      "id, order_number, total, subtotal, shipping_cost, discount_amount, discount_code, status, payment_method, payment_status, shipping_name, shipping_address, shipping_city, tracking_number, postex_status, created_at, order_items(id, product_id, product_name, product_options, quantity, unit_price, total_price, products(slug, product_images(image_url))), returns(id, status)"
    )
    .eq("customer_id", user?.id ?? "")
    .neq("status", "pending")
    .order("created_at", { ascending: false });

  // One row per product this user has ever reviewed (product_reviews is
  // unique on product_id + auth_user_id) — used to hide "Write a Review"
  // on order lines for products already reviewed, per the customer UI
  // matrix in docs/order_status_flow.md.
  const { data: reviews } = await supabase
    .from("product_reviews")
    .select("product_id, status")
    .eq("auth_user_id", user?.id ?? "");

  const allOrders = (orders ?? []) as unknown as CustomerOrderRow[];
  const reviewsByProductId = new Map((reviews ?? []).map((r) => [r.product_id, r.status]));

  return (
    <div className="space-y-8">
      {/* Heading */}
      <div className="border-b border-border pb-6">
        <h1 className="text-lg font-semibold text-foreground mb-0.5">My Orders</h1>
        <p className="text-sm text-muted-foreground">
          Track and manage your orders here.
        </p>
      </div>

      <OrdersClient allOrders={allOrders} reviewsByProductId={Object.fromEntries(reviewsByProductId)} />
    </div>
  );
}
