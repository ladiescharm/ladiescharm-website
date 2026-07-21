"use server";

import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { adjustStockForOrderItems } from "@/lib/stock";

export async function cancelOrder(orderId: number, reason: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  // Fetch the order to check payment status
  const { data: order } = await supabase
    .from("orders")
    .select("payment_status")
    .eq("id", orderId)
    .eq("customer_id", user.id)
    // Cancellable only while the order is freshly `confirmed` — once the
    // admin moves it to `processing` the cancel request is locked.
    .eq("status", "confirmed")
    .single();

  if (!order) return { error: "Order not found or not eligible for cancellation." };

  // Insert into cancellations table
  const { error: cancelError } = await supabase
    .from("cancellations")
    .insert({
      order_id: orderId,
      customer_id: user.id,
      reason,
    });

  if (cancelError) {
    console.error("Cancel order error (insert):", cancelError);
    return { error: "Failed to record cancellation." };
  }

  const updates: any = { status: "cancelled" };
  if (order.payment_status === "paid") {
    updates.payment_status = "refund_pending";
  }

  // Update order status
  const { error } = await supabase
    .from("orders")
    .update(updates)
    .eq("id", orderId);

  if (error) {
    console.error("Cancel order error:", error);
    return { error: "Failed to cancel order." };
  }

  // Restore the stock this order had taken. Reads are fine through the
  // user-scoped client (customer owns this order), but the actual stock
  // write needs the service-role client (catalog writes are service-role
  // only — see rls_rules.sql).
  const { data: items } = await supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);

  if (items && items.length > 0) {
    const admin = createAdminClient();
    await adjustStockForOrderItems(admin, items, 1);
  }

  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  revalidatePath("/admin");
  return { success: true };
}

export async function initiateReturn(orderId: number, reason: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  // Step 1: Verify order belongs to user and is delivered
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .eq("customer_id", user.id)
    .eq("status", "delivered")
    .single();

  if (orderError || !order) {
    return { error: "Order not eligible for return." };
  }

  // Step 2: Insert into returns table
  const { error: returnError } = await supabase
    .from("returns")
    .insert({
      order_id: orderId,
      customer_id: user.id,
      reason,
      status: "pending"
    });

  if (returnError) {
    console.error("Initiate return error:", returnError);
    return { error: "Failed to submit return request." };
  }

  // Step 3: Update order status
  await supabase
    .from("orders")
    .update({ status: "return_requested" })
    .eq("id", orderId);

  revalidatePath("/profile/orders");
  revalidatePath("/admin");
  return { success: true };
}

import { addCartItem } from "@/app/actions/cart";

export async function reorderOrderItems(orderId: number) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  // Fetch the items for this order
  const { data: items, error } = await supabase
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);

  if (error || !items) {
    return { error: "Failed to fetch order items." };
  }

  // Add each item to the cart
  for (const item of items) {
    await addCartItem(item.product_id, item.variant_id, item.quantity, "");
  }

  return { success: true };
}
