/**
 * Order-confirmation dispatch. Fetches everything the template needs and
 * sends it — kept separate from client.ts (transport) and templates/ (pure
 * markup) so each piece stays easy to test/replace on its own.
 *
 * Call sites (each fires exactly once per order):
 *  - api/checkout/route.ts        — right after a COD order is inserted
 *  - order/success/actions.ts     — the moment a rapidpay order is first
 *                                    marked `paid` (guarded there so a
 *                                    page refresh never double-sends)
 */
import { createAdminClient } from "@/utils/supabase/admin";
import { sendEmail, SENDERS, getOrderEmails, allowOrderEmails } from "./client";
import { SITE_URL } from "./components";
import { orderConfirmationTemplate, orderDeliveredTemplate, orderShippedTemplate, paymentFailedTemplate, type EmailOrderItem } from "./templates/orders";
import { newOrderAdminAlertTemplate } from "./templates/admin";
import { getPostExTrackingUrl } from "@/lib/postex";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: "Cash on Delivery",
  rapidpay: "Online Payment",
};

/** product_options is a free-form JSON object, e.g. {"Color": "Gold"} —
 * flatten it into "Color: Gold · Size: Small" for the line-item subtext. */
function formatProductOptions(options: unknown): string {
  if (!options || typeof options !== "object") return "";
  return Object.entries(options as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");
}

/**
 * Fetches order + order_items and sends the order-confirmation email.
 * Never throws — a failed/misconfigured send should never break checkout
 * or the order/success flow that calls it (mirrors sendEmail() itself).
 */
export async function sendOrderConfirmationEmail(
  admin: ReturnType<typeof createAdminClient>,
  orderId: number
): Promise<void> {
  try {
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select(
        "order_number, contact_email, shipping_name, shipping_address, shipping_city, shipping_state, payment_method, subtotal, shipping_cost, total, created_at"
      )
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      console.error("[Email] Order confirmation — order not found:", orderId, orderError);
      return;
    }
    if (!order.contact_email) {
      console.warn(`[Email] Skipping order confirmation for #${order.order_number} — no contact email on file.`);
      return;
    }

    const { data: items, error: itemsError } = await admin
      .from("order_items")
      .select("product_name, product_options, quantity, unit_price, total_price")
      .eq("order_id", orderId);

    if (itemsError) {
      console.error("[Email] Order confirmation — failed to load items:", orderId, itemsError);
      return;
    }

    const emailItems: EmailOrderItem[] = (items ?? []).map((item) => ({
      name: item.product_name,
      meta: [`Qty ${item.quantity}`, formatProductOptions(item.product_options)].filter(Boolean).join(" · "),
      price: item.total_price,
    }));

    const shippingAddressHtml = [
      order.shipping_name,
      order.shipping_address,
      [order.shipping_city, order.shipping_state].filter(Boolean).join(", "),
    ]
      .filter(Boolean)
      .join("<br>");

    const { subject, html } = orderConfirmationTemplate({
      customerName: order.shipping_name || "there",
      orderNumber: order.order_number,
      orderDateIso: order.created_at,
      paymentMethodLabel: PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method,
      items: emailItems,
      subtotal: order.subtotal,
      shippingCost: order.shipping_cost,
      total: order.total,
      shippingAddressHtml,
      trackUrl: `${SITE_URL}/profile/orders`,
    });

    const result = await sendEmail({ from: SENDERS.noreply, to: order.contact_email, subject, html, category: "orderConfirmation" });
    if (!result.success) {
      console.error(`[Email] Order confirmation for #${order.order_number} failed to send:`, result.error);
    }
  } catch (err) {
    console.error("[Email] Unexpected failure sending order confirmation:", err);
  }
}

/**
 * Fetches order + order_items and sends the "new order" alert to every
 * address in ORDER_EMAILS (falls back to ADMIN_EMAILS), skipped entirely when
 * ALLOW_ORDER_EMAILS is false. Same call sites and once-per-order guarantee as
 * sendOrderConfirmationEmail — call both together; each fails independently
 * and never throws.
 */
export async function sendNewOrderAdminAlert(
  admin: ReturnType<typeof createAdminClient>,
  orderId: number
): Promise<void> {
  try {
    const adminEmails = getOrderEmails();
    if (!allowOrderEmails()) {
      console.warn("[Email] Skipping new-order admin alert — ALLOW_ORDER_EMAILS is disabled.");
      return;
    }
    if (adminEmails.length === 0) {
      console.warn("[Email] Skipping new-order admin alert — ORDER_EMAILS/ADMIN_EMAILS is not configured.");
      return;
    }

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("order_number, shipping_name, payment_method, payment_status, total")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      console.error("[Email] New-order admin alert — order not found:", orderId, orderError);
      return;
    }

    const { data: items, error: itemsError } = await admin
      .from("order_items")
      .select("quantity")
      .eq("order_id", orderId);

    if (itemsError) {
      console.error("[Email] New-order admin alert — failed to load items:", orderId, itemsError);
      return;
    }

    const itemsCount = (items ?? []).reduce((sum, item) => sum + (item.quantity || 1), 0);
    const paymentSummary =
      order.payment_method === "cod"
        ? "Cash on Delivery"
        : `${order.payment_status === "paid" ? "Paid" : "Pending"} · Online Payment`;

    const { subject, html } = newOrderAdminAlertTemplate({
      orderNumber: order.order_number,
      customerName: order.shipping_name || "Guest",
      itemsCount,
      total: order.total,
      paymentSummary,
      dashboardUrl: `${SITE_URL}/admin/orders`,
    });

    const result = await sendEmail({ from: SENDERS.admin, to: adminEmails, subject, html, category: "newOrderAdminAlert" });
    if (!result.success) {
      console.error(`[Email] New-order admin alert for #${order.order_number} failed to send:`, result.error);
    }
  } catch (err) {
    console.error("[Email] Unexpected failure sending new-order admin alert:", err);
  }
}

/**
 * Fetches order and sends the "delivered" email. Call once, right after
 * `orders.status` is actually written as `delivered` in the DB — both the
 * PostEx webhook (webhook/postex/route.ts) and the admin poll fallback
 * (syncPostExOrdersStatus in app/admin/actions.ts) go through the same
 * guarded applyPostexCascade() first, so a duplicate/out-of-order courier
 * update throws before reaching that write and this never double-fires.
 */
export async function sendOrderDeliveredEmail(
  admin: ReturnType<typeof createAdminClient>,
  orderId: number
): Promise<boolean> {
  try {
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("order_number, contact_email, shipping_name")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      console.error("[Email] Order-delivered — order not found:", orderId, orderError);
      return false;
    }
    if (!order.contact_email) {
      console.warn(`[Email] Skipping delivered email for #${order.order_number} — no contact email on file.`);
      return false;
    }

    const { subject, html } = orderDeliveredTemplate({
      customerName: order.shipping_name || "there",
      orderNumber: order.order_number,
      ordersUrl: `${SITE_URL}/profile/orders`,
    });

    const result = await sendEmail({ from: SENDERS.noreply, to: order.contact_email, subject, html, category: "orderDelivered" });
    if (!result.success) {
      console.error(`[Email] Delivered email for #${order.order_number} failed to send:`, result.error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[Email] Unexpected failure sending delivered email:", err);
    return false;
  }
}

/**
 * Fetches order and sends the "shipped" email. Call once, right after
 * `orders.status` is written as `shipped` — same two call sites and same
 * once-per-order guarantee as sendOrderDeliveredEmail (see its docstring).
 */
export async function sendOrderShippedEmail(
  admin: ReturnType<typeof createAdminClient>,
  orderId: number
): Promise<void> {
  try {
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("order_number, contact_email, shipping_name, shipping_address, shipping_city, shipping_state, tracking_number")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      console.error("[Email] Order-shipped — order not found:", orderId, orderError);
      return;
    }
    if (!order.contact_email) {
      console.warn(`[Email] Skipping shipped email for #${order.order_number} — no contact email on file.`);
      return;
    }
    if (!order.tracking_number) {
      // Shouldn't normally happen — applyPostexCascade only moves an order
      // to `shipped` once PostEx has assigned a tracking number — but don't
      // send a broken "track your package" email if it somehow does.
      console.warn(`[Email] Skipping shipped email for #${order.order_number} — no tracking number on file.`);
      return;
    }

    const shippingAddressHtml = [
      order.shipping_name,
      order.shipping_address,
      [order.shipping_city, order.shipping_state].filter(Boolean).join(", "),
    ]
      .filter(Boolean)
      .join("<br>");

    const { subject, html } = orderShippedTemplate({
      customerName: order.shipping_name || "there",
      orderNumber: order.order_number,
      trackingNumber: order.tracking_number,
      trackUrl: getPostExTrackingUrl(order.tracking_number),
      shippingAddressHtml,
    });

    const result = await sendEmail({ from: SENDERS.noreply, to: order.contact_email, subject, html, category: "orderShipped" });
    if (!result.success) {
      console.error(`[Email] Shipped email for #${order.order_number} failed to send:`, result.error);
    }
  } catch (err) {
    console.error("[Email] Unexpected failure sending shipped email:", err);
  }
}

/**
 * Sends the "payment failed" email using order data the caller already has
 * in hand — unlike the other dispatch functions above, this one doesn't
 * fetch by orderId, because payment/failure/actions.ts deletes the pending
 * rapidpay order row (or in the fallback branch, marks it failed) right
 * around this call, so there's no guarantee the row is still there or
 * still reflects the right state by the time this runs.
 */
export async function sendPaymentFailedEmail(params: {
  orderNumber: string;
  contactEmail: string | null;
  retryUrl: string;
}): Promise<void> {
  try {
    if (!params.contactEmail) {
      console.warn(`[Email] Skipping payment-failed email for #${params.orderNumber} — no contact email on file.`);
      return;
    }

    const { subject, html } = paymentFailedTemplate({
      orderNumber: params.orderNumber,
      retryUrl: params.retryUrl,
    });

    const result = await sendEmail({ from: SENDERS.noreply, to: params.contactEmail, subject, html, category: "paymentFailed" });
    if (!result.success) {
      console.error(`[Email] Payment-failed email for #${params.orderNumber} failed to send:`, result.error);
    }
  } catch (err) {
    console.error("[Email] Unexpected failure sending payment-failed email:", err);
  }
}
