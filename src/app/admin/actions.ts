"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adjustStockForOrderItems } from "@/lib/stock";

// ── Auth guard ────────────────────────────────────────────────────────────────

export async function requireAdmin() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    redirect("/");
  }
  return user;
}

// ── Dashboard Data ────────────────────────────────────────────────────────────

export async function getDashboardData() {
  await requireAdmin();
  const admin = createAdminClient();

  const now = new Date();
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

  const [
    { count: totalProducts },
    { count: totalCategories },
    { data: allOrders },
    { data: thisMonthOrders },
    { data: lastMonthOrders },
    { data: recentOrders },
    { data: ordersByStatus },
  ] = await Promise.all([
    admin.from("products").select("id", { count: "exact", head: true }),
    admin.from("categories").select("id", { count: "exact", head: true }),
    admin.from("orders").select("total, status, payment_status, created_at"),
    admin.from("orders").select("total").gte("created_at", startOfThisMonth),
    admin.from("orders").select("total").gte("created_at", startOfLastMonth).lt("created_at", startOfThisMonth),
    admin.from("orders")
      .select("id, order_number, shipping_name, total, status, payment_method, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    admin.from("orders").select("status"),
  ]);

  const totalRevenue = (allOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const thisMonthRevenue = (thisMonthOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const lastMonthRevenue = (lastMonthOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const revenueGrowth = lastMonthRevenue > 0
    ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100
    : null;

  const confirmedOrders = (ordersByStatus ?? []).filter(o => o.status === "confirmed").length;
  const processingOrders = (ordersByStatus ?? []).filter(o => o.status === "processing").length;
  const shippedOrders = (ordersByStatus ?? []).filter(o => o.status === "shipped").length;
  const deliveredOrders = (ordersByStatus ?? []).filter(o => o.status === "delivered").length;
  const cancelledOrders = (ordersByStatus ?? []).filter(o => o.status === "cancelled").length;

  return {
    totalProducts: totalProducts ?? 0,
    totalCategories: totalCategories ?? 0,
    totalOrders: (allOrders ?? []).length,
    totalRevenue,
    thisMonthRevenue,
    lastMonthRevenue,
    revenueGrowth,
    confirmedOrders,
    processingOrders,
    shippedOrders,
    deliveredOrders,
    cancelledOrders,
    recentOrders: recentOrders ?? [],
  };
}

// ── Image Upload ──────────────────────────────────────────────────────────────

export async function uploadImage(formData: FormData) {
  await requireAdmin();
  const file = formData.get("file") as File | null;
  if (!file) return { error: "No file provided" };

  const admin = createAdminClient();
  const fileExt = file.name.split('.').pop();
  const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
  const filePath = `categories/${fileName}`;

  const { error } = await admin.storage.from("images").upload(filePath, file);
  if (error) return { error: error.message };

  const { data } = admin.storage.from("images").getPublicUrl(filePath);
  return { url: data.publicUrl };
}

// ── Orders ────────────────────────────────────────────────────────────────────

export async function updateOrderStatus(orderId: number, status: string) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", orderId)
    .single();

  const updates: any = { status };
  if (status === "returned" && order?.payment_status === "paid") {
    updates.payment_status = "refund_pending";
  }
  if (status === "cancelled" && order?.payment_status === "paid") {
    updates.payment_status = "refund_pending";
  }

  const { error } = await admin
    .from("orders")
    .update(updates)
    .eq("id", orderId);

  if (error) {
    return { error: error.message };
  }

  // Restore stock the first time an order lands on cancelled/returned —
  // guarded so re-saving the same status, or moving between the two,
  // never restocks twice.
  const wasAlreadyTerminal = order?.status === "cancelled" || order?.status === "returned";
  if (!wasAlreadyTerminal && (status === "cancelled" || status === "returned")) {
    const { data: items } = await admin
      .from("order_items")
      .select("product_id, variant_id, quantity")
      .eq("order_id", orderId);

    if (items && items.length > 0) {
      await adjustStockForOrderItems(admin, items, 1);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true };
}

export async function updatePaymentStatus(orderId: number, paymentStatus: string) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("orders")
    .update({ payment_status: paymentStatus })
    .eq("id", orderId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true };
}