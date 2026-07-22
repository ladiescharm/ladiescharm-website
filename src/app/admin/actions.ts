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
      .select("id, order_number, shipping_name, total, status, payment_method, payment_status, created_at, tracking_number, postex_status")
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

// ── Store Settings ────────────────────────────────────────────────────────────

export async function getAutoBookPostExSetting(): Promise<boolean> {
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", "auto_book_postex")
      .single();

    if (error || !data) {
      return true; // Default to true if setting not saved yet
    }
    return data.value === "true";
  } catch (err) {
    return true;
  }
}

export async function setAutoBookPostExSetting(enabled: boolean) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: "auto_book_postex",
      value: enabled ? "true" : "false",
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to update auto_book_postex setting:", error);
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  return { success: true, enabled };
}

export interface ShippingSettings {
  sameCityRate: number;
  diffCityRate: number;
  freeShippingThreshold: number;
  warehouseCity: string;
}

export async function getShippingSettings(): Promise<ShippingSettings> {
  const admin = createAdminClient();
  try {
    const { data } = await admin
      .from("store_settings")
      .select("key, value")
      .in("key", [
        "shipping_same_city",
        "shipping_diff_city",
        "free_shipping_threshold",
        "warehouse_city",
      ]);

    const settingsMap: Record<string, string> = {};
    if (data) {
      data.forEach((row) => {
        settingsMap[row.key] = row.value;
      });
    }

    return {
      sameCityRate: Number(settingsMap["shipping_same_city"] || 150),
      diffCityRate: Number(settingsMap["shipping_diff_city"] || 250),
      freeShippingThreshold: Number(settingsMap["free_shipping_threshold"] || 3000),
      warehouseCity: settingsMap["warehouse_city"] || "Lahore",
    };
  } catch (err) {
    return {
      sameCityRate: 150,
      diffCityRate: 250,
      freeShippingThreshold: 3000,
      warehouseCity: "Lahore",
    };
  }
}

// ── Orders ────────────────────────────────────────────────────────────────────

export async function getAllOrdersAdmin() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, order_number, customer_id, contact_email, contact_phone, shipping_name, shipping_address, shipping_city, shipping_state, shipping_country, notes, payment_method, payment_status, subtotal, shipping_cost, total, status, tracking_number, postex_status, created_at, order_items(id, product_id, product_name, product_options, quantity, unit_price, total_price, products(slug, product_images(image_url)))")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch admin orders:", error);
    return [];
  }

  return orders || [];
}

export async function bookOrderWithPostEx(orderId: number, orderType: 'Normal' | 'Reversed' = 'Normal') {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select("id, order_number, shipping_name, contact_phone, shipping_address, shipping_city, notes, payment_method, payment_status, total, tracking_number")
    .eq("id", orderId)
    .single();

  if (orderErr || !order) {
    return { error: "Order not found" };
  }

  if (order.tracking_number && orderType === 'Normal') {
    return { success: true, trackingNumber: order.tracking_number, message: "Order is already booked with PostEx." };
  }

  const { data: items } = await admin
    .from("order_items")
    .select("product_name, quantity")
    .eq("order_id", orderId);

  const orderDetail = (items || []).map((i: any) => `${i.product_name || 'Item'} (x${i.quantity})`).join(", ");
  const itemsCount = (items || []).reduce((acc: number, i: any) => acc + (i.quantity || 1), 0);

  // For COD Normal order: amount to collect is order.total. For Reverse return or paid online orders: invoicePayment = 0.
  const isPrepaid = orderType === 'Reversed' || order.payment_status === "paid" || order.payment_method !== "cod";
  const invoicePayment = isPrepaid ? 0 : order.total;

  const { createPostExOrder } = await import("@/lib/postex");
  const postexRes = await createPostExOrder({
    orderRefNumber: orderType === 'Reversed' ? `${order.order_number}-RET` : order.order_number,
    customerName: order.shipping_name,
    customerPhone: order.contact_phone,
    deliveryAddress: order.shipping_address,
    cityName: order.shipping_city,
    invoicePayment,
    itemsCount,
    orderDetail: `${orderType === 'Reversed' ? '[RETURN PICKUP] ' : ''}${orderDetail || `Order ${order.order_number}`}`,
    orderType,
    transactionNotes: order.notes ? `${orderType === 'Reversed' ? 'Return Pickup: ' : ''}${order.notes}` : (orderType === 'Reversed' ? 'Return Pickup' : ''),
  });

  if (!postexRes.success || !postexRes.trackingNumber) {
    return { error: postexRes.error || "PostEx booking failed" };
  }

  const updates: any = {
    tracking_number: postexRes.trackingNumber,
    postex_status: postexRes.orderStatus || "UnBooked",
  };

  if (orderType === 'Reversed') {
    updates.status = "return_requested";
  }

  await admin
    .from("orders")
    .update(updates)
    .eq("id", orderId);

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, trackingNumber: postexRes.trackingNumber, orderType };
}

export async function cancelPostExBooking(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("status, payment_status, tracking_number")
    .eq("id", orderId)
    .single();

  if (!order || !order.tracking_number) {
    return { error: "No tracking number found for this order." };
  }

  const { cancelPostExOrder } = await import("@/lib/postex");
  const res = await cancelPostExOrder(order.tracking_number);

  if (!res.success) {
    return { error: res.error || "Failed to cancel PostEx booking." };
  }

  const wasAlreadyTerminal = order.status === "cancelled" || order.status === "returned";
  const updates: Record<string, any> = {
    postex_status: "Cancelled",
    status: "cancelled",
  };

  if (order.payment_status === "paid") {
    updates.payment_status = "refund_pending";
  }

  await admin
    .from("orders")
    .update(updates)
    .eq("id", orderId);

  if (!wasAlreadyTerminal) {
    const { data: items } = await admin
      .from("order_items")
      .select("product_id, variant_id, quantity")
      .eq("order_id", orderId);

    if (items && items.length > 0) {
      await adjustStockForOrderItems(admin, items, 1);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");

  return { success: true };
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

// ── PostEx Automatic Status Sync ──────────────────────────────────────────────

export async function syncPostExOrdersStatus() {
  await requireAdmin();
  const admin = createAdminClient();

  const { getAllPostExOrders } = await import('@/lib/postex');
  const postexOrders = await getAllPostExOrders();

  if (!postexOrders || postexOrders.length === 0) {
    return { success: true, updatedCount: 0 };
  }

  let updatedCount = 0;

  for (const px of postexOrders) {
    if (!px.trackingNumber && !px.orderRefNumber) continue;

    const pxStatus = px.transactionStatus || 'UnBooked';

    // Map PostEx status to Ladies Charm order status
    let mappedOrderStatus: string | null = null;
    const lowerStatus = pxStatus.toLowerCase();

    if (lowerStatus.includes('delivered')) {
      mappedOrderStatus = 'delivered';
    } else if (lowerStatus.includes('returned') || lowerStatus.includes('return to origin')) {
      mappedOrderStatus = 'returned';
    } else if (lowerStatus.includes('out for delivery') || lowerStatus.includes('out for return') || lowerStatus.includes('in-transit')) {
      mappedOrderStatus = 'shipped';
    } else if (lowerStatus.includes('warehouse') || lowerStatus.includes('booked') || lowerStatus.includes('picked')) {
      mappedOrderStatus = 'processing';
    }

    const { data: matchedOrders } = await admin
      .from('orders')
      .select('id, status, postex_status, tracking_number')
      .or(`tracking_number.eq.${px.trackingNumber},order_number.eq.${px.orderRefNumber || ''}`);

    if (matchedOrders && matchedOrders.length > 0) {
      for (const order of matchedOrders) {
        const updates: Record<string, any> = {};
        if (order.postex_status !== pxStatus) {
          updates.postex_status = pxStatus;
        }
        if (!order.tracking_number && px.trackingNumber) {
          updates.tracking_number = px.trackingNumber;
        }
        if (mappedOrderStatus && order.status !== mappedOrderStatus) {
          if (order.status !== 'cancelled' || mappedOrderStatus === 'returned') {
            updates.status = mappedOrderStatus;
          }
        }

        if (Object.keys(updates).length > 0) {
          await admin.from('orders').update(updates).eq('id', order.id);
          updatedCount++;
        }
      }
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath('/profile/orders');

  return { success: true, updatedCount };
}