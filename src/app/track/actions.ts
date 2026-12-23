"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { getPostExTrackingUrl } from "@/lib/postex";
import {
  getPostexCustomerStatusLabel,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/order-state-machine";

export interface TrackedOrderItem {
  id: number;
  product_id: number | null;
  product_name: string;
  product_options: Record<string, string> | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  discount_amount: number;
  image: string | null;
  slug: string | null;
}

export interface TrackedOrderResult {
  order_number: string;
  created_at: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  total: number;
  shipping_city: string;
  tracking_number: string | null;
  courierStatusLabel: string | null;
  trackingUrl: string | null;
  items: TrackedOrderItem[];
}

type RawOrderItemRow = {
  id: number;
  product_id: number | null;
  product_name: string;
  product_options: Record<string, string> | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  discount_amount: number | null;
  products:
    | { slug: string | null; product_images: { image_url: string; sort_order: number }[] | null }
    | { slug: string | null; product_images: { image_url: string; sort_order: number }[] | null }[]
    | null;
  product_variants:
    | { variant_images: { image_url: string; sort_order: number }[] | null }
    | { variant_images: { image_url: string; sort_order: number }[] | null }[]
    | null;
};

const first = <T>(val: T | T[] | null | undefined): T | null =>
  (Array.isArray(val) ? val[0] : val) ?? null;

export async function trackGuestOrder(
  orderNumber: string,
  phone: string
): Promise<{ order?: TrackedOrderResult; error?: string }> {
  const normalizedOrder = orderNumber.trim().replace(/^#/, "");
  const phoneDigits = phone.replace(/\D/g, "");

  if (!normalizedOrder) {
    return { error: "Please enter your order number." };
  }
  if (phoneDigits.length < 10) {
    return { error: "Please enter the phone number used on the order." };
  }
  if (!/^[A-Za-z0-9-]+$/.test(normalizedOrder)) {
    return {
      error: "We couldn't find an order matching that order number and phone number.",
    };
  }

  const targetLast10 = phoneDigits.slice(-10);
  const admin = createAdminClient();

  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, order_number, created_at, status, payment_method, payment_status, subtotal, shipping_cost, discount_amount, total, shipping_city, contact_phone, tracking_number, postex_status, order_items(id, product_id, product_name, product_options, quantity, unit_price, total_price, discount_amount, products(slug, product_images(image_url, sort_order)), product_variants(variant_images(image_url, sort_order)))"
    )
    .ilike("order_number", normalizedOrder)
    .neq("status", "pending")
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[trackGuestOrder] query error:", error.message);
    return { error: "Unable to look up your order right now. Please try again." };
  }

  const contactDigits = (order?.contact_phone ?? "").replace(/\D/g, "");
  if (!order || contactDigits.length < 10 || contactDigits.slice(-10) !== targetLast10) {
    return {
      error: "We couldn't find an order matching that order number and phone number.",
    };
  }

  const items: TrackedOrderItem[] = ((order.order_items ?? []) as RawOrderItemRow[]).map(
    (item) => {
      const prod = first(item.products);
      const variant = first(item.product_variants);
      const variantImgs = (variant?.variant_images ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order);
      const productImgs = (prod?.product_images ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order);

      return {
        id: item.id,
        product_id: item.product_id,
        product_name: item.product_name,
        product_options: item.product_options,
        quantity: item.quantity,
        unit_price: item.unit_price,
        total_price: item.total_price,
        discount_amount: item.discount_amount ?? 0,
        image: variantImgs[0]?.image_url ?? productImgs[0]?.image_url ?? null,
        slug: prod?.slug ?? null,
      };
    }
  );

  return {
    order: {
      order_number: order.order_number,
      created_at: order.created_at,
      status: order.status as OrderStatus,
      payment_method: order.payment_method as PaymentMethod,
      payment_status: order.payment_status as PaymentStatus,
      subtotal: order.subtotal,
      shipping_cost: order.shipping_cost,
      discount_amount: order.discount_amount ?? 0,
      total: order.total,
      shipping_city: order.shipping_city,
      tracking_number: order.tracking_number,
      courierStatusLabel: getPostexCustomerStatusLabel(order.postex_status),
      trackingUrl: order.tracking_number
        ? getPostExTrackingUrl(order.tracking_number)
        : null,
      items,
    },
  };
}
