"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";

export async function markPaymentSuccess(orderNumber: string) {
  const supabase = createAdminClient();

  // Get the order
  const { data: order } = await supabase
    .from("orders")
    .select("id, payment_method, payment_status, status")
    .eq("order_number", orderNumber)
    .single();

  if (!order) return { error: "Order not found" };

  // If already paid, do nothing
  if (order.payment_status === "paid") return { success: true, paymentMethod: order.payment_method, status: order.status };

  // Only mark as paid if it was rapidpay
  if (order.payment_method === "rapidpay") {
    const { error } = await supabase
      .from("orders")
      .update({ payment_status: "paid" })
      .eq("id", order.id);

    if (error) {
      console.error("Failed to mark order as paid:", error);
      return { error: "Failed to update payment status" };
    }
  }

  // Force a cache revalidation so the admin dashboard and user profile show the new status immediately
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, paymentMethod: order.payment_method, status: order.status };
}
