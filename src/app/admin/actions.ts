"use server";

import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { adjustStockForOrderItems } from "@/lib/stock";
import { syncSalesCountForOrder } from "@/lib/sales-count";
import { mapWithConcurrency } from "@/lib/concurrency";
import type { DarazChannel } from "@/lib/types";
import { sendOrderDeliveredEmail, sendOrderShippedEmail } from "@/lib/email/send";
import {
  DEFAULT_SHIPPING_CONFIG,
  mergeShippingConfig,
  courierNotes,
  type ShippingConfig,
} from "@/lib/shipping";
import {
  DEFAULT_ANNOUNCEMENT_CONFIG,
  mergeAnnouncementConfig,
  type AnnouncementConfig,
} from "@/lib/announcement";
import {
  DEFAULT_HERO_SLIDES,
  mergeHeroSlidesConfig,
  type HeroSlideConfig,
} from "@/lib/hero-slides";
import { DEFAULT_EMAIL_TOGGLES, type EmailToggles } from "@/lib/email/categories";
import {
  guardAdminBookPostex,
  guardAdminCancelPostex,
  guardAdminRebookPostex,
  guardAdminCancelOrder,
  computeAdminManualStatusPatch,
  guardAdminManualPaymentStatus,
  guardAdminBookPostexReturn,
  guardAdminRejectReturn,
  guardAdminProcessRefund,
  applyPostexCascade,
  getPostexStatusCode,
  postexLabel,
  InvalidTransitionError,
  type OrderStatus,
  type PaymentStatus,
  type OrderRecord,
  type ReturnRecord,
} from "@/lib/order-state-machine";
import { notFound } from "next/navigation";
import type { AdminOrderRow } from "./orders/OrdersAdminClient";
import type { ServiceKey } from "@/lib/integrations-check";
import {
  computeBoost,
  mulberry32,
  rankPercentile,
  validateBoostParams,
  type BoostParams,
  type BoostPattern,
} from "@/lib/boost";

// ── Auth guard ────────────────────────────────────────────────────────────────

export async function requireAdmin() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    notFound();
  }
  return user;
}

/**
 * Same ADMIN_EMAILS check as requireAdmin(), but returns a boolean instead
 * of redirecting. Used by the root layout to decide whether to render the
 * "Admin Dashboard" link in the account dropdown/mobile drawer — ADMIN_EMAILS
 * is server-only, so this can't be computed inside Header.tsx (a client
 * component) and has to be passed down as a plain boolean prop instead.
 */
export async function isAdminUser(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  return adminEmails.includes(email.toLowerCase());
}

// ── Dashboard Data ────────────────────────────────────────────────────────────

/** One order row shaped for the money math below. Nested embeds arrive as a
 *  bare object at runtime (many-to-one) even though the generated types say
 *  array — normalise with `one()`. `product_variants.cost` wins over
 *  `products.cost`, same precedence the orders page uses. */
type DashboardOrder = {
  id: number;
  total: number | null;
  status: string;
  created_at: string;
  order_items?: {
    quantity: number | null;
    unit_price: number | null;
    total_price: number | null;
    product_variants: { cost: number | null } | { cost: number | null }[] | null;
    products:
      | { id: number; name: string; slug: string; cost: number | null }
      | { id: number; name: string; slug: string; cost: number | null }[]
      | null;
  }[] | null;
};

const one = <T>(embed: T | T[] | null | undefined): T | null =>
  (Array.isArray(embed) ? embed[0] : embed) ?? null;

const DASHBOARD_DAYS = 30;

export async function getDashboardData() {
  await requireAdmin();
  const admin = createAdminClient();

  const now = new Date();
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

  const [
    { count: totalProducts },
    { count: totalCategories },
    { count: totalVarients },
    { data: stockRows },
    { data: allOrders },
    { data: recentOrders },
    { data: ordersByStatus },
    { count: totalCustomers },
    { count: newCustomersThisMonth },
  ] = await Promise.all([
    admin.from("products").select("id", { count: "exact", head: true }),
    admin.from("categories").select("id", { count: "exact", head: true }),
    admin.from("product_variants").select("id", { count: "exact", head: true }),
    admin.from("product_variants").select("stock, products(id, name, slug)"),
    admin.from("orders")
      .select("id, total, status, created_at, order_items(quantity, unit_price, total_price, product_variants(cost), products(id, name, slug, cost))")
      .neq("status", "pending"),
    admin.from("orders")
      .select("id, order_number, shipping_name, total, status, payment_method, payment_status, created_at, tracking_number, postex_status")
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(8),
    admin.from("orders").select("status").neq("status", "pending"),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("profiles")
      .select("id", { count: "exact", head: true })
      .gte("created_at", startOfThisMonth),
  ]);

  const orders = (allOrders ?? []) as DashboardOrder[];
  const itemCost = (i: NonNullable<DashboardOrder["order_items"]>[number]) =>
    (one(i.product_variants)?.cost ?? one(i.products)?.cost ?? 0) * (i.quantity || 0);
  /** Order total minus the cost of the goods it contains. */
  const netRevenue = (o: DashboardOrder): number =>
    (o.total ?? 0) - (o.order_items ?? []).reduce((sum, i) => sum + itemCost(i), 0);

  const delivered = orders.filter((o) => o.status === "delivered");
  const grossRevenue = delivered.reduce((sum, o) => sum + (o.total ?? 0), 0);
  const cogs = delivered.reduce(
    (sum, o) => sum + (o.order_items ?? []).reduce((s, i) => s + itemCost(i), 0),
    0
  );
  const grossProfit = grossRevenue - cogs;
  const netRevenueTotal = delivered.reduce((sum, o) => sum + netRevenue(o), 0);
  const thisMonthRevenue = delivered
    .filter((o) => o.created_at >= startOfThisMonth)
    .reduce((sum, o) => sum + netRevenue(o), 0);
  const lastMonthRevenue = delivered
    .filter((o) => o.created_at >= startOfLastMonth && o.created_at < startOfThisMonth)
    .reduce((sum, o) => sum + netRevenue(o), 0);
  const revenueGrowth = lastMonthRevenue > 0
    ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100
    : null;

  const unitsSold = delivered.reduce(
    (sum, o) => sum + (o.order_items ?? []).reduce((s, i) => s + (i.quantity || 0), 0),
    0
  );

  /** Revenue per product across delivered orders, ranked. */
  const byProduct = new Map<number, { name: string; slug: string; revenue: number; units: number }>();
  for (const order of delivered) {
    for (const item of order.order_items ?? []) {
      const product = one(item.products);
      if (!product) continue;
      const row = byProduct.get(product.id) ?? {
        name: product.name,
        slug: product.slug,
        revenue: 0,
        units: 0,
      };
      row.revenue += item.total_price ?? (item.unit_price ?? 0) * (item.quantity || 0);
      row.units += item.quantity || 0;
      byProduct.set(product.id, row);
    }
  }
  const topProducts = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  /** Daily revenue/profit/orders across the window, oldest first, zero-filled
   *  so the chart has no gaps for quiet days. */
  const dayMap = new Map<string, { revenue: number; profit: number; orders: number }>();
  for (let i = 0; i < DASHBOARD_DAYS; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DASHBOARD_DAYS - 1 - i));
    dayMap.set(d.toISOString().slice(0, 10), { revenue: 0, profit: 0, orders: 0 });
  }
  for (const order of delivered) {
    const bucket = dayMap.get(order.created_at.slice(0, 10));
    if (!bucket) continue;
    bucket.revenue += order.total ?? 0;
    bucket.profit += netRevenue(order);
    bucket.orders += 1;
  }
  const dailySeries = [...dayMap.entries()].map(([date, v]) => ({ date, ...v }));

  /** Products with a variant at or below the restock threshold, worst first.
   *  One row per product — its lowest-stocked variant. */
  const lowestPerProduct = new Map<number, { name: string; slug: string; stock: number }>();
  for (const row of stockRows ?? []) {
    const product = one(
      (row as { products?: { id: number; name: string; slug: string } | { id: number; name: string; slug: string }[] | null })
        .products
    );
    if (!product) continue;
    const stock = row.stock ?? 0;
    const prev = lowestPerProduct.get(product.id);
    if (!prev || stock < prev.stock) {
      lowestPerProduct.set(product.id, { name: product.name, slug: product.slug, stock });
    }
  }
  const lowStock = [...lowestPerProduct.values()]
    .filter((r) => r.stock <= 5)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8);

  const confirmedOrders = (ordersByStatus ?? []).filter(o => o.status === "confirmed").length;
  const processingOrders = (ordersByStatus ?? []).filter(o => o.status === "processing").length;
  const shippedOrders = (ordersByStatus ?? []).filter(o => o.status === "shipped").length;
  const deliveredOrders = (ordersByStatus ?? []).filter(o => o.status === "delivered").length;
  const cancelledOrders = (ordersByStatus ?? []).filter(o => o.status === "cancelled_by_admin" || o.status === "cancelled_by_customer").length;
  const totalStock = (stockRows ?? []).reduce((sum, v) => sum + (v.stock ?? 0), 0);

  return {
    totalProducts: totalProducts ?? 0,
    totalCategories: totalCategories ?? 0,
    totalVarients: totalVarients ?? 0,
    totalStock,
    totalOrders: orders.length,
    totalRevenue: netRevenueTotal,
    thisMonthRevenue,
    lastMonthRevenue,
    revenueGrowth,
    grossRevenue,
    cogs,
    grossProfit,
    grossMargin: grossRevenue > 0 ? (grossProfit / grossRevenue) * 100 : null,
    avgOrderValue: delivered.length > 0 ? grossRevenue / delivered.length : 0,
    unitsSold,
    topProducts,
    dailySeries,
    lowStock,
    totalCustomers: totalCustomers ?? 0,
    newCustomersThisMonth: newCustomersThisMonth ?? 0,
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
  } catch {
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

// Packing charge drawn from every order's profit in /admin/orders.
const PACKING_CHARGE_KEY = "packing_charge";

export async function getPackingChargeSetting(): Promise<number> {
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", PACKING_CHARGE_KEY)
      .single();

    if (error || !data) return 20;
    const n = Number(data.value);
    return Number.isFinite(n) && n >= 0 ? n : 20;
  } catch {
    return 20;
  }
}

export async function savePackingChargeSetting(amount: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const n = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(n) || n < 0) {
    return { error: "Packing charge must be a non-negative number." };
  }

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: PACKING_CHARGE_KEY,
      value: String(n),
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to update packing charge setting:", error);
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/settings");
  return { success: true, amount: n };
}

const EMAIL_TOGGLES_KEY = "email_toggles";

/**
 * Per-category transactional email toggles (order confirmation, shipped,
 * delivered, payment-failed, new-order admin alert — see
 * lib/email/categories.ts for the canonical list). Every send funnels
 * through sendEmail() in lib/email/client.ts, which checks the toggle for
 * its own category before ever calling Resend. Missing/partial/corrupt
 * settings fall back to DEFAULT_EMAIL_TOGGLES (all on) so email keeps
 * working until an admin deliberately switches a category off — useful for
 * staging/testing without spamming real inboxes.
 */
export async function getEmailTogglesSetting(): Promise<EmailToggles> {
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", EMAIL_TOGGLES_KEY)
      .single();

    if (error || !data) return DEFAULT_EMAIL_TOGGLES;
    return { ...DEFAULT_EMAIL_TOGGLES, ...JSON.parse(data.value) };
  } catch {
    return DEFAULT_EMAIL_TOGGLES;
  }
}

export async function setEmailTogglesSetting(toggles: EmailToggles) {
  await requireAdmin();
  const admin = createAdminClient();

  const merged = { ...DEFAULT_EMAIL_TOGGLES, ...toggles };

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: EMAIL_TOGGLES_KEY,
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to update email_toggles setting:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/settings");
  return { success: true, toggles: merged };
}

const SHIPPING_CONFIG_KEY = "postex_shipping_config";

const getCachedShippingConfig = unstable_cache(
  async (): Promise<ShippingConfig> => {
    const admin = createAdminClient();
    try {
      const { data, error } = await admin
        .from("store_settings")
        .select("value")
        .eq("key", SHIPPING_CONFIG_KEY)
        .single();

      if (error || !data) return DEFAULT_SHIPPING_CONFIG;
      return mergeShippingConfig(JSON.parse(data.value));
    } catch (err) {
      console.error("Failed to load PostEx shipping config, using defaults:", err);
      return DEFAULT_SHIPPING_CONFIG;
    }
  },
  ["shipping-config"],
  { tags: ["shipping-config"], revalidate: 300 }
);

/**
 * Public read — the storefront checkout page needs this (via
 * /api/shipping/cities) to price shipping for anonymous shoppers, so this
 * intentionally has no requireAdmin() guard. Missing/partial/corrupt
 * settings all fall back gracefully to DEFAULT_SHIPPING_CONFIG via
 * mergeShippingConfig, mirroring the old getShippingSettings behavior.
 */
export async function getPostExShippingConfig(): Promise<ShippingConfig> {
  return getCachedShippingConfig();
}

/** Admin-only write — see AdminShippingSettingsClient in /admin/settings. */
export async function setPostExShippingConfig(config: ShippingConfig) {
  await requireAdmin();
  const admin = createAdminClient();

  const merged = mergeShippingConfig(config);

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: SHIPPING_CONFIG_KEY,
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to save PostEx shipping config:", error);
    return { error: "Failed to save shipping settings." };
  }

  revalidateTag("shipping-config", { expire: 0 });
  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  revalidatePath("/cart");
  return { success: true, config: merged };
}

const ANNOUNCEMENT_CONFIG_KEY = "announcement_config";

const getCachedAnnouncementConfig = unstable_cache(
  async (): Promise<AnnouncementConfig> => {
    const admin = createAdminClient();
    try {
      const { data, error } = await admin
        .from("store_settings")
        .select("value")
        .eq("key", ANNOUNCEMENT_CONFIG_KEY)
        .single();

      if (error || !data) return DEFAULT_ANNOUNCEMENT_CONFIG;
      return mergeAnnouncementConfig(JSON.parse(data.value));
    } catch (err) {
      console.error("Failed to load announcement config, using defaults:", err);
      return DEFAULT_ANNOUNCEMENT_CONFIG;
    }
  },
  ["announcement-config"],
  { tags: ["announcement-config"], revalidate: 300 }
);

/**
 * Public read — same rationale as getPostExShippingConfig: the storefront
 * root layout needs this on every page load to render the announcement bar
 * and popup for anonymous visitors, so this intentionally has no
 * requireAdmin() guard. Missing/partial/corrupt settings fall back
 * gracefully to DEFAULT_ANNOUNCEMENT_CONFIG via mergeAnnouncementConfig.
 */
export async function getAnnouncementConfig(): Promise<AnnouncementConfig> {
  return getCachedAnnouncementConfig();
}

/** Admin-only write — see AnnouncementSettingsClient in /admin/settings. */
export async function setAnnouncementConfig(config: AnnouncementConfig) {
  await requireAdmin();
  const admin = createAdminClient();

  const merged = mergeAnnouncementConfig(config);

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: ANNOUNCEMENT_CONFIG_KEY,
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to save announcement config:", error);
    return { error: "Failed to save announcement settings." };
  }

  revalidateTag("announcement-config", { expire: 0 });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  return { success: true, config: merged };
}

export type DarazAskChannel = DarazChannel;

const DARAZ_ASK_CHANNEL_KEY = "daraz_ask_channel";

/**
 * Where newly discovered Daraz products get their "ask": the WhatsApp
 * quote-reply flow, or the in-app sync modal (web). Default whatsapp.
 */
export async function getDarazAskChannelSetting(): Promise<DarazAskChannel> {
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from("store_settings")
      .select("value")
      .eq("key", DARAZ_ASK_CHANNEL_KEY)
      .single();
    if (error || !data) return "whatsapp";
    return data.value === "web" ? "web" : "whatsapp";
  } catch {
    return "whatsapp";
  }
}

/** Admin-only write — see GeneralSettingsClient in /admin/settings. */
export async function setDarazAskChannelSetting(channel: DarazAskChannel) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: DARAZ_ASK_CHANNEL_KEY,
      value: channel,
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to update daraz_ask_channel setting:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/products");
  return { success: true, channel };
}

const HERO_SLIDES_CONFIG_KEY = "hero_slides_config";

const getCachedHeroSlidesConfig = unstable_cache(
  async (): Promise<HeroSlideConfig[]> => {
    const admin = createAdminClient();
    try {
      const { data, error } = await admin
        .from("store_settings")
        .select("value")
        .eq("key", HERO_SLIDES_CONFIG_KEY)
        .maybeSingle();

      if (error || !data) return DEFAULT_HERO_SLIDES;
      return mergeHeroSlidesConfig(JSON.parse(data.value));
    } catch (err) {
      console.error("Failed to load hero slides config, using defaults:", err);
      return DEFAULT_HERO_SLIDES;
    }
  },
  ["hero-slides-config"],
  { tags: ["hero-slides"], revalidate: 300 }
);

export async function getHeroSlidesConfig(): Promise<HeroSlideConfig[]> {
  return getCachedHeroSlidesConfig();
}

export async function setHeroSlidesConfig(slides: HeroSlideConfig[]) {
  await requireAdmin();
  const admin = createAdminClient();
  const merged = mergeHeroSlidesConfig(slides);

  const { error } = await admin
    .from("store_settings")
    .upsert({
      key: HERO_SLIDES_CONFIG_KEY,
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error("Failed to save hero slides config:", error);
    return { error: "Failed to save hero slides." };
  }

  revalidateTag("hero-slides", { expire: 0 });
  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { success: true, slides: merged };
}

export type HeroProductOption = {
  slug: string;
  name: string;
  images: string[];
};

export async function getHeroProductOptions(): Promise<HeroProductOption[]> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("products")
    .select("slug, name, product_images ( image_url, sort_order )")
    .eq("hidden", false)
    .not("slug", "is", null)
    .order("name", { ascending: true });

  if (error) {
    console.error("Failed to load hero product options:", error.message);
    return [];
  }

  const bySlug = new Map<string, HeroProductOption>();
  for (const row of (data ?? []) as Array<{
    slug: string | null;
    name: string;
    product_images: Array<{ image_url: string; sort_order: number }> | null;
  }>) {
    const slug = (row.slug ?? "").trim();
    const images = (row.product_images ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((img) => img.image_url)
      .filter(Boolean);
    if (!slug || images.length === 0) continue;

    const existing = bySlug.get(slug);
    if (!existing || images.length > existing.images.length) {
      bySlug.set(slug, { slug, name: row.name, images });
    }
  }

  return Array.from(bySlug.values());
}

/** Admin-only — store a token + IG user id pasted from Graph API Explorer,
 * bypassing OAuth when the Facebook consent flow can't complete. */
export async function saveInstagramManualCredentials(input: {
  accessToken: string;
  igUserId: string;
  igUsername?: string;
}) {
  await requireAdmin();
  const token = input.accessToken.trim();
  const userId = input.igUserId.trim();
  if (!token || !userId) return { error: "Access token and IG user id are both required." };

  const admin = createAdminClient();
  const { error } = await admin.from("instagram_tokens").upsert(
    {
      access_token: token,
      ig_user_id: userId,
      ig_username: input.igUsername?.trim() || null,
      access_expires_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    console.error("Failed to save Instagram credentials:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/settings");
  return { success: true };
}

/** Admin-only — store an access/refresh token pasted from the Daraz Open
 * Platform API console, bypassing OAuth. Fixed 30-day access window — pasted
 * tokens usually have no reliable expiry, and getValidAccessToken() needs a
 * concrete expiration to decide refresh vs. re-auth. */
export async function saveDarazManualCredentials(input: {
  accessToken: string;
  refreshToken?: string;
  accountId?: string;
}) {
  await requireAdmin();
  const token = input.accessToken.trim();
  if (!token) return { error: "Access token is required." };

  const admin = createAdminClient();
  const { error } = await admin.from("daraz_tokens").upsert({
    account_id: input.accountId?.trim() || null,
    access_token: token,
    refresh_token: input.refreshToken?.trim() || null,
    access_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    refresh_expires_at: null,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("Failed to save Daraz credentials:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/settings");
  return { success: true };
}

/** Every external service + config flag the Settings → Integrations tab shows,
 * probed live. Each item resolves independently so the client can green rows
 * as they finish instead of waiting for the slowest ping. */
export async function getEnvConfigStatuses() {
  await requireAdmin();
  const { checkEnvConfig } = await import("@/lib/integrations-check");
  return checkEnvConfig();
}

export async function checkServiceStatus(service: ServiceKey) {
  await requireAdmin();
  const { SERVICE_CHECKS } = await import("@/lib/integrations-check");
  return SERVICE_CHECKS[service]();
}

// ── Orders ────────────────────────────────────────────────────────────────────

export async function getAllOrdersAdmin(): Promise<AdminOrderRow[]> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, order_number, customer_id, contact_email, contact_phone, shipping_name, shipping_address, shipping_city, shipping_state, shipping_country, notes, admin_notes, payment_method, payment_status, subtotal, shipping_cost, discount_amount, total, status, tracking_number, postex_status, stock_deducted_at, created_at, order_items(id, product_id, variant_id, product_name, product_options, quantity, unit_price, total_price, discount_amount, products(price, cost, weight, weight_unit, slug, product_images(image_url)), product_variants(id, product_id, price, cost, weight, weight_unit, variant_images(image_url))), returns(id, status, reason, created_at)")
    .neq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch admin orders:", error);
    return [];
  }

  return (orders || []) as unknown as AdminOrderRow[];
}

/**
 * Clears orders sitting in 'pending' status that were created more than 1 hour ago.
 * Restores any reserved stock before deleting the records.
 */
export async function clearPendingOrdersOlderThanOneHour() {
  await requireAdmin();
  const admin = createAdminClient();

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { data: pendingOrders, error: fetchErr } = await admin
    .from("orders")
    .select("id, order_items(product_id, variant_id, quantity)")
    .eq("status", "pending")
    .lt("created_at", oneHourAgo);

  if (fetchErr || !pendingOrders) {
    console.error("Failed to fetch pending orders for cleanup:", fetchErr);
    return { error: "Failed to fetch pending orders." };
  }

  if (pendingOrders.length === 0) {
    return { success: true, count: 0 };
  }

  for (const order of pendingOrders) {
    if (order.order_items && order.order_items.length > 0) {
      await adjustStockForOrderItems(
        admin,
        order.order_items.map((i: { product_id: number | null; variant_id: number | null; quantity: number }) => ({
          product_id: i.product_id as number,
          variant_id: i.variant_id,
          quantity: i.quantity,
        })),
        1
      );
    }
  }

  const idsToDelete = pendingOrders.map((o) => o.id);
  const { error: deleteErr } = await admin
    .from("orders")
    .delete()
    .in("id", idsToDelete);

  if (deleteErr) {
    console.error("Failed to delete pending orders:", deleteErr);
    return { error: "Failed to delete pending orders." };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, count: idsToDelete.length };
}

/**
 * Admin-only internal notes on an order — a private scratchpad, distinct
 * from `notes` (the customer's own delivery instructions from checkout,
 * which also feeds PostEx's transactionNotes). Never selected in any
 * customer-facing query (profile/orders, order/success, checkout) — admin
 * panel only.
 */
export async function updateOrderAdminNotes(orderId: number, adminNotes: string) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("orders")
    .update({ admin_notes: adminNotes })
    .eq("id", orderId);

  if (error) {
    console.error("Failed to update admin notes:", error);
    return { error: "Failed to save notes." };
  }

  revalidatePath("/admin/orders");
  return { success: true, admin_notes: adminNotes };
}

export type AdminOrderAddressInput = {
  shipping_name: string;
  contact_phone: string;
  contact_email: string;
  shipping_address: string;
  shipping_city: string;
  shipping_state: string;
  shipping_country: string;
};

export async function updateOrderAdminAddress(orderId: number, input: AdminOrderAddressInput) {
  await requireAdmin();
  const admin = createAdminClient();
  const fields = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, value.trim()])
  ) as AdminOrderAddressInput;

  if (!fields.shipping_name || !fields.contact_phone || !fields.shipping_address || !fields.shipping_city || !fields.shipping_state) {
    return { error: "Name, phone, address, city, and province are required." };
  }

  const { error } = await admin
    .from("orders")
    .update({
      shipping_name: fields.shipping_name,
      contact_phone: fields.contact_phone,
      contact_email: fields.contact_email || null,
      shipping_address: fields.shipping_address,
      shipping_city: fields.shipping_city,
      shipping_state: fields.shipping_state,
      shipping_country: fields.shipping_country || "PK",
    })
    .eq("id", orderId);

  if (error) {
    console.error("Failed to update order address:", error);
    return { error: "Failed to save the delivery address." };
  }

  revalidatePath("/admin/orders");
  return { success: true, orderPatch: fields };
}

export async function bookOrderWithPostEx(orderId: number, orderType: 'Normal' | 'Reversed' = 'Normal') {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select("id, order_number, shipping_name, contact_phone, shipping_address, shipping_city, notes, payment_method, payment_status, status, total, tracking_number, postex_status")
    .eq("id", orderId)
    .single();

  if (orderErr || !order) {
    return { error: "Order not found" };
  }

  // ── Guarded per docs/order_status_flow.md ────────────────────────────────
  // Normal = "Book PostEx" admin action (order & courier matrix).
  // Reversed = "Book PostEx Return" (return requests matrix) — needs the
  // linked `returns` row, which must exist and still be pending.
  let returnRow: ReturnRecord & { id: number } | null = null;
  try {
    if (orderType === 'Normal') {
      guardAdminBookPostex(order as OrderRecord);
    } else {
      const { data: ret } = await admin
        .from("returns")
        .select("id, status")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!ret) return { error: "No return request found for this order." };
      returnRow = ret;
      guardAdminBookPostexReturn(order as OrderRecord, ret as ReturnRecord);
    }
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { data: items } = await admin
    .from("order_items")
    .select("product_name, quantity")
    .eq("order_id", orderId);

  // const orderDetail = (items || []).map((i: any) => `${i.product_name || 'Item'} (x${i.quantity})`).join(", ");
  const orderDetail = `${orderType === 'Reversed' ? '[RETURN] ' : ''}Ladies Charm Order ${order.order_number}`;
  const itemsCount = (items || []).reduce((acc: number, i: { quantity: number | null }) => acc + (i.quantity || 1), 0);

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
    orderDetail: `${orderType === 'Reversed' ? '[RETURN PICKUP] ' : ''}${orderDetail || `Order ${order.order_number}`} | ${courierNotes(order.notes)}`,
    orderType,
    transactionNotes: `${orderType === 'Reversed' ? 'Return Pickup: ' : ''}${courierNotes(order.notes)}`,
  });

  if (!postexRes.success || !postexRes.trackingNumber) {
    return { error: postexRes.error || "PostEx booking failed" };
  }

  const updates: Record<string, unknown> = {
    tracking_number: postexRes.trackingNumber,
    postex_status: postexLabel(1), // Unbooked — a fresh booking always starts here regardless of what text PostEx echoed back
  };

  if (orderType === 'Normal') {
    // "Book PostEx" also moves the order into processing (see admin/actions matrix).
    updates.status = "processing";
  } else if (returnRow) {
    // "Book PostEx Return" approves the return and queues a refund if paid.
    const { returnPatch, orderPatch } = guardAdminBookPostexReturn(order as OrderRecord, returnRow as ReturnRecord);
    await admin.from("returns").update(returnPatch).eq("id", returnRow.id);
    Object.assign(updates, orderPatch);
  }

  await admin
    .from("orders")
    .update(updates)
    .eq("id", orderId);

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, trackingNumber: postexRes.trackingNumber, orderType, orderPatch: updates };
}

/**
 * "Cancel PostEx" — courier-only unassign (admin/actions matrix, section A).
 * Requires postex_status == 1 (Unbooked). Does NOT cancel the order, touch
 * payment, or restock — that's "Cancel Order" (adminCancelOrder below).
 */
export async function cancelPostexBooking(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("status, payment_method, payment_status, postex_status, tracking_number")
    .eq("id", orderId)
    .single();

  if (!order) return { error: "Order not found." };

  let patch: { postex_status: string };
  try {
    patch = guardAdminCancelPostex(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  if (order.tracking_number) {
    const { cancelPostExOrder } = await import("@/lib/postex");
    const res = await cancelPostExOrder(order.tracking_number);
    if (!res.success) {
      return { error: res.error || "Failed to cancel PostEx booking." };
    }
  }

  await admin.from("orders").update(patch).eq("id", orderId);

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return { success: true, patch };
}

/** "Rebook PostEx" — courier-only, from Un-Assigned By Me (7) back to a
 * fresh booking. PostEx's integration guide (docs/postex.md) doesn't expose
 * a dedicated "rebook" endpoint, so this re-submits via the same
 * create-order call used for the original booking. */
export async function rebookPostex(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, order_number, status, shipping_name, contact_phone, shipping_address, shipping_city, notes, payment_method, payment_status, total, postex_status")
    .eq("id", orderId)
    .single();

  if (!order) return { error: "Order not found." };

  try {
    guardAdminRebookPostex(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { data: items } = await admin
    .from("order_items")
    .select("product_name, quantity")
    .eq("order_id", orderId);

  // const orderDetail = (items || []).map((i: any) => `${i.product_name || 'Item'} (x${i.quantity})`).join(", ");
  const orderDetail = `Ladies Charm Order ${order.order_number}`;
  const itemsCount = (items || []).reduce((acc: number, i: { quantity: number | null }) => acc + (i.quantity || 1), 0);
  const invoicePayment = order.payment_status === "paid" || order.payment_method !== "cod" ? 0 : order.total;

  const { createPostExOrder } = await import("@/lib/postex");
  const postexRes = await createPostExOrder({
    orderRefNumber: order.order_number,
    customerName: order.shipping_name,
    customerPhone: order.contact_phone,
    deliveryAddress: order.shipping_address,
    cityName: order.shipping_city,
    invoicePayment,
    itemsCount,
    orderDetail: `${orderDetail || `Order ${order.order_number}`} | ${courierNotes(order.notes)}`,
    transactionNotes: courierNotes(order.notes),
  });

  if (!postexRes.success || !postexRes.trackingNumber) {
    return { error: postexRes.error || "PostEx rebooking failed" };
  }

  await admin
    .from("orders")
    .update({ tracking_number: postexRes.trackingNumber, postex_status: postexLabel(1) })
    .eq("id", orderId);

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");

  return {
    success: true,
    trackingNumber: postexRes.trackingNumber,
    patch: { tracking_number: postexRes.trackingNumber, postex_status: postexLabel(1) },
  };
}

// ── Orders ────────────────────────────────────────────────────────────────────

/** "Cancel Order" — admin side (admin/actions matrix, section A). Allowed
 * while confirmed or processing; restocks and queues a refund if paid. If a
 * PostEx booking is still sitting unbooked, this also unassigns it (courier
 * cancel is best-effort — a failed courier call doesn't block the order
 * cancellation; postex_status is only patched once the call succeeds, so
 * "Cancel PostEx" stays available afterward as a manual fallback). This is
 * the order-level cancel — see cancelPostexBooking above for the
 * courier-only "Cancel PostEx" action. */
export async function adminCancelOrder(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("status, payment_method, payment_status, postex_status, tracking_number")
    .eq("id", orderId)
    .single();

  if (!order) return { error: "Order not found." };

  let patch;
  try {
    patch = guardAdminCancelOrder(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  if (patch.postex_status && order.tracking_number) {
    const { cancelPostExOrder } = await import("@/lib/postex");
    const res = await cancelPostExOrder(order.tracking_number);
    if (!res.success) {
      // Don't block the order cancellation over a courier API hiccup — just
      // leave postex_status untouched so "Cancel PostEx" remains available
      // as a manual fallback.
      delete patch.postex_status;
    }
  }

  const { error } = await admin.from("orders").update(patch).eq("id", orderId);
  if (error) return { error: error.message };

  const { data: items } = await admin
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);

  if (items && items.length > 0) {
    await adjustStockForOrderItems(admin, items, 1);
  }

  revalidatePath("/admin");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true, patch };
}

/** Manual status override from /admin/orders — updates status (and aligned
 * payment_status via computeAdminManualStatusPatch), syncs product sales_count
 * when entering or leaving 'delivered', and restores stock when transitioning
 * from a non-cancelled status into a cancelled status. */
export async function adminUpdateOrderStatus(orderId: number, nextStatus: OrderStatus) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, status, payment_method, payment_status, order_items(product_id, variant_id, quantity)")
    .eq("id", orderId)
    .single();

  if (!order) return { error: "Order not found." };
  if (order.status === nextStatus) {
    return { success: true, patch: { status: nextStatus } };
  }

  let patch;
  try {
    patch = computeAdminManualStatusPatch(
      order as Pick<OrderRecord, "status" | "payment_method" | "payment_status">,
      nextStatus
    );
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { error } = await admin.from("orders").update(patch).eq("id", orderId);
  if (error) return { error: error.message };

  if (nextStatus === "delivered" || order.status === "delivered") {
    await syncSalesCountForOrder(admin, orderId);
  }

  const wasCancelled =
    order.status === "cancelled_by_admin" || order.status === "cancelled_by_customer";
  const isNowCancelled =
    nextStatus === "cancelled_by_admin" || nextStatus === "cancelled_by_customer";

  if (!wasCancelled && isNowCancelled) {
    const stockItems = (order.order_items ?? [])
      .filter((item: { product_id: number | null; variant_id: number | null; quantity: number }) => item.product_id != null)
      .map((item: { product_id: number | null; variant_id: number | null; quantity: number }) => ({
        product_id: item.product_id as number,
        variant_id: item.variant_id,
        quantity: item.quantity,
      }));
    if (stockItems.length > 0) {
      await adjustStockForOrderItems(admin, stockItems, 1);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true, patch };
}

export async function adminUpdatePaymentStatus(
  orderId: number,
  paymentStatus: PaymentStatus
) {
  await requireAdmin();
  const admin = createAdminClient();

  let patch;
  try {
    patch = guardAdminManualPaymentStatus(paymentStatus);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { error } = await admin.from("orders").update(patch).eq("id", orderId);
  if (error) return { error: error.message };

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true, patch };
}

export async function adminBulkUpdateOrderStatus(
  orderIds: number[],
  nextStatus: OrderStatus
) {
  await requireAdmin();
  const uniqueIds = Array.from(new Set(orderIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    return { updatedCount: 0, patches: [] as { id: number; patch: Record<string, unknown> }[], errors: [] as string[] };
  }

  const admin = createAdminClient();
  const { data: orders, error: fetchErr } = await admin
    .from("orders")
    .select("id, order_number, status, payment_method, payment_status, order_items(product_id, variant_id, quantity)")
    .in("id", uniqueIds);

  if (fetchErr || !orders) {
    return { updatedCount: 0, patches: [], errors: [fetchErr?.message ?? "Failed to fetch orders."] };
  }

  const patches: { id: number; patch: Record<string, unknown> }[] = [];
  const errors: string[] = [];

  for (const order of orders) {
    if (order.status === nextStatus) continue;

    let patch;
    try {
      patch = computeAdminManualStatusPatch(
        order as Pick<OrderRecord, "status" | "payment_method" | "payment_status">,
        nextStatus
      );
    } catch (err) {
      errors.push(
        `#${order.order_number}: ${err instanceof Error ? err.message : "Invalid transition"}`
      );
      continue;
    }

    const { error } = await admin.from("orders").update(patch).eq("id", order.id);
    if (error) {
      errors.push(`#${order.order_number}: ${error.message}`);
      continue;
    }

    if (nextStatus === "delivered" || order.status === "delivered") {
      await syncSalesCountForOrder(admin, order.id);
    }

    const wasCancelled =
      order.status === "cancelled_by_admin" || order.status === "cancelled_by_customer";
    const isNowCancelled =
      nextStatus === "cancelled_by_admin" || nextStatus === "cancelled_by_customer";

    if (!wasCancelled && isNowCancelled) {
      const stockItems = (order.order_items ?? [])
        .filter(
          (item: { product_id: number | null; variant_id: number | null; quantity: number }) =>
            item.product_id != null
        )
        .map(
          (item: { product_id: number | null; variant_id: number | null; quantity: number }) => ({
            product_id: item.product_id as number,
            variant_id: item.variant_id,
            quantity: item.quantity,
          })
        );
      if (stockItems.length > 0) {
        await adjustStockForOrderItems(admin, stockItems, 1);
      }
    }

    patches.push({ id: order.id, patch: patch as Record<string, unknown> });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");

  return { updatedCount: patches.length, patches, errors };
}

/** Permanently deletes an order and everything attached to it (items, returns,
 * cancellations) from the database. Stock is restored first if it was deducted
 * at checkout, so inventory isn't left short. Admin-only. */
export async function deleteOrder(orderId: number): Promise<{ error: string | null }> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order, error: fetchError } = await admin
    .from("orders")
    .select("id, stock_deducted_at, order_items(product_id, variant_id, quantity)")
    .eq("id", orderId)
    .single();

  if (fetchError || !order) return { error: fetchError?.message ?? "Order not found" };

  if (order.stock_deducted_at) {
    const items = order.order_items ?? [];
    if (items.length > 0) {
      await adjustStockForOrderItems(admin, items, 1);
    }
  }

  const { error } = await admin.from("orders").delete().eq("id", orderId);
  if (error) return { error: error.message };

  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return { error: null };
}

/** Re-sends the "delivered" email for an order (manual retry when the
 * automatic send on the PostEx webhook/sync didn't fire). */
export async function resendOrderDeliveredEmail(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, status")
    .eq("id", orderId)
    .single();

  if (!order) return { error: "Order not found." };
  if (order.status !== "delivered") return { error: "Only delivered orders get a delivered email." };

  const sent = await sendOrderDeliveredEmail(admin, order.id);
  if (!sent) {
    return { error: "Could not send delivered email. Check that the order has a contact email and try again." };
  }
  return { success: true };
}

/** "Reject Return" — return requests matrix, section B. Reverts the order
 * back to `delivered`. */
export async function adminRejectReturn(returnId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: ret } = await admin.from("returns").select("id, order_id, status").eq("id", returnId).single();
  if (!ret) return { error: "Return not found." };

  let returnPatch, orderPatch;
  try {
    ({ returnPatch, orderPatch } = guardAdminRejectReturn(ret as ReturnRecord));
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { error } = await admin.from("returns").update(returnPatch).eq("id", returnId);
  if (error) return { error: error.message };

  await admin.from("orders").update(orderPatch).eq("id", ret.order_id);
  await syncSalesCountForOrder(admin, ret.order_id); // back to delivered

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/profile/orders");
  return { success: true, returnPatch, orderPatch };
}

/** "Process Refund" — reviews & refund matrix, section C. Admin confirms a
 * manual bank/JazzCash/Easypaisa transfer already happened. */
export async function adminProcessRefund(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin.from("orders").select("payment_status").eq("id", orderId).single();
  if (!order) return { error: "Order not found." };

  let patch;
  try {
    patch = guardAdminProcessRefund(order as OrderRecord);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return { error: err.message };
    throw err;
  }

  const { error } = await admin.from("orders").update(patch).eq("id", orderId);
  if (error) return { error: error.message };

  revalidatePath("/admin");
  revalidatePath("/profile");
  revalidatePath("/profile/orders");
  return { success: true, patch };
}

// ── PostEx Automatic Status Sync ──────────────────────────────────────────────

/**
 * Polls PostEx's get-all-order endpoint and, for every matching local order,
 * runs the same guarded cascade a real webhook would (applyPostexCascade in
 * lib/order-state-machine.ts) — see the note there: PostEx's integration
 * guide doesn't document an outbound webhook, so this poll is the mechanism
 * standing in for one today.
 */
/** Live tracking lookup for the admin orders UI. */
export async function trackOrderWithPostex(trackingNumber: string) {
  await requireAdmin();
  const { trackPostExOrder } = await import("@/lib/postex");
  const res = await trackPostExOrder(trackingNumber);
  if (!res.success) return res;

  // Persist the live courier status back to the order row so the admin
  // dashboard reflects what PostEx actually has (manual cancels on the
  // PostEx portal, out-of-band status changes, etc.).
  const admin = createAdminClient();
  await admin
    .from("orders")
    .update({ postex_status: res.orderStatus || null })
    .or(`tracking_number.eq.${trackingNumber},order_number.eq.${trackingNumber}`);

  revalidatePath("/admin");
  revalidatePath("/admin/orders");

  return res;
}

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

    const newCode = getPostexStatusCode(px.transactionStatus ?? null);
    if (newCode == null) continue; // unrecognized/legacy status text — skip rather than guess

    const { data: matchedOrders } = await admin
      .from('orders')
      .select('id, status, payment_method, payment_status, postex_status, tracking_number')
      .or(`tracking_number.eq.${px.trackingNumber},order_number.eq.${px.orderRefNumber || ''}`);

    if (!matchedOrders || matchedOrders.length === 0) continue;

    for (const order of matchedOrders) {
      // A return in 'approved' status means this tracking number's next
      // update is the reverse-pickup leg, not the original forward shipment.
      const { data: approvedReturn } = await admin
        .from('returns')
        .select('id, status')
        .eq('order_id', order.id)
        .eq('status', 'approved')
        .maybeSingle();

      let patch;
      try {
        patch = applyPostexCascade(order as OrderRecord, newCode, Boolean(approvedReturn));
      } catch (err) {
        // Out-of-order/duplicate poll result for this order — skip it,
        // don't let one bad row stop the rest of the sync.
        if (err instanceof InvalidTransitionError) continue;
        throw err;
      }

      if (!order.tracking_number && px.trackingNumber) {
        (patch as { tracking_number?: string }).tracking_number = px.trackingNumber;
      }

      const { return_status, ...orderPatch } = patch;
      await admin.from('orders').update(orderPatch).eq('id', order.id);
      if (orderPatch.status && (orderPatch.status === "delivered" || order.status === "delivered")) {
        await syncSalesCountForOrder(admin, order.id);
      }
      if (return_status && approvedReturn) {
        await admin.from('returns').update({ status: return_status }).eq('id', approvedReturn.id);
      }
      if (orderPatch.status === "delivered") {
        sendOrderDeliveredEmail(admin, order.id).catch((err) =>
          console.error("[PostEx Sync] Delivered email failed:", err)
        );
      } else if (orderPatch.status === "shipped") {
        sendOrderShippedEmail(admin, order.id).catch((err) =>
          console.error("[PostEx Sync] Shipped email failed:", err)
        );
      }
      updatedCount++;
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath('/profile/orders');

  return { success: true, updatedCount };
}
// ─── Daraz sales import (units sold) ─────────────────────────────────────────

export type SalesImportResult = {
  imported: number;
  unmatched: number;
  errors: string[];
};

type DarazSalesRow = {
  productId: string | number;
  unitsSold: number;
};

/** Import Daraz units-sold into products.daraz_sales_count (matched by
 * daraz_id). Web channel sales live in sales_count (recalculated from orders),
 * so this import never touches sales_count — the display total is
 * sales_count + daraz_sales_count + physical_sales_count. */
export async function importDarazSales(rows: DarazSalesRow[]): Promise<SalesImportResult> {
  await requireAdmin();
  const admin = createAdminClient();

  const darazIds = [...new Set(rows.map((r) => Number(r.productId)).filter(Boolean))];
  const { data: products } = await admin
    .from("products")
    .select("id, daraz_id")
    .in("daraz_id", darazIds);

  const productIdByDaraz = new Map<number, number>();
  for (const p of products ?? []) {
    if (p.daraz_id) productIdByDaraz.set(p.daraz_id, p.id);
  }

  const result: SalesImportResult = { imported: 0, unmatched: 0, errors: [] };

  for (const row of rows) {
    const darazId = Number(row.productId);
    const websiteProductId = productIdByDaraz.get(darazId);
    const unitsSold = Math.max(0, Number(row.unitsSold) || 0);

    if (!websiteProductId) {
      result.unmatched++;
      continue;
    }

    const { error } = await admin
      .from("products")
      .update({ daraz_sales_count: unitsSold })
      .eq("id", websiteProductId);

    if (error) {
      result.errors.push(`Failed for daraz_id=${darazId}: ${error.message}`);
      continue;
    }
    result.imported++;
  }

  revalidatePath("/admin/products");
  return result;
}

// ─── Recalculate product sales from web orders ──────────────────────────────

/** Recompute products.sales_count from DELIVERED web orders (units per product),
 * overwriting whatever is stored. Daraz/physical sales live in their own columns and
 * add on to this total for display, so they're left untouched here. Runs fully
 * server-side in Postgres — one RPC instead of one query per product. */
export async function recalculateProductSales(): Promise<SalesImportResult> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("recalculate_product_sales");

  if (error) return { imported: 0, unmatched: 0, errors: [error.message] };

  revalidatePath("/admin/products");
  revalidatePath("/admin/orders");
  return { imported: Number(data ?? 0), unmatched: 0, errors: [] };
}

// ─── Physical sales boost ────────────────────────────────────────────────────────

export type BoostSalesResult = {
  imported: number;
  errors: string[];
  totalPhysical: number;
  avgPhysical: number;
  seed: number;
  pattern: BoostPattern;
};

/** Assign a boosted physical_sales_count to every product using the params from the
 * Boost Sales dialog. Same seed + same params → identical output. Seed omitted
 * → random seed chosen per run. Re-runs re-randomize against the same real
 * base — the physical count never feeds back into itself. */
export async function boostProductSales(params: BoostParams): Promise<BoostSalesResult> {
  await requireAdmin();
  const invalid = validateBoostParams(params);
  if (invalid) throw new Error(`Invalid boost params: ${invalid}`);
  const seed = params.seed ?? Math.floor(Math.random() * 0xffffffff);
  const random = mulberry32(seed);
  const admin = createAdminClient();

  const { data: products, error } = await admin
    .from("products")
    .select("id, sales_count, daraz_sales_count");

  if (error) return { imported: 0, errors: [error.message], totalPhysical: 0, avgPhysical: 0, seed, pattern: params.pattern };

  const realSales = (products ?? []).map((p) => (p.sales_count ?? 0) + (p.daraz_sales_count ?? 0));
  const sortedReal = [...realSales].sort((a, b) => a - b);

  const result: BoostSalesResult = { imported: 0, errors: [], totalPhysical: 0, avgPhysical: 0, seed, pattern: params.pattern };

  // computeBoost consumes `random` in order, so compute every value first,
  // then apply the updates with bounded concurrency.
  const boosted = (products ?? []).map((p, i) => ({
    id: p.id,
    physical: computeBoost({
      realSales: realSales[i],
      rank01: rankPercentile(realSales[i], sortedReal),
      params,
      random,
    }),
  }));

  const errors = await mapWithConcurrency(boosted, 8, async ({ id, physical }) => {
    const { error: upErr } = await admin
      .from("products")
      .update({ physical_sales_count: physical })
      .eq("id", id);
    return upErr ? `Failed for product id=${id}: ${upErr.message}` : null;
  });

  boosted.forEach(({ physical }, i) => {
    if (errors[i]) result.errors.push(errors[i]!);
    else {
      result.imported++;
      result.totalPhysical += physical;
    }
  });

  result.avgPhysical = result.imported > 0 ? Math.round(result.totalPhysical / result.imported) : 0;
  revalidatePath("/admin/products");
  revalidatePath("/admin/orders");
  return result;
}

/** Set physical_sales_count to 0 for every product — removes the visual boost.
 * Real web and Daraz sales are left untouched. Re-applyable anytime. */
export async function resetPhysicalSales(): Promise<SalesImportResult> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: products } = await admin.from("products").select("id");

  const result: SalesImportResult = { imported: 0, unmatched: 0, errors: [] };

  const ids = (products ?? []).map((p) => p.id);
  if (ids.length > 0) {
    const { data: updated, error: upErr } = await admin
      .from("products")
      .update({ physical_sales_count: 0 })
      .in("id", ids)
      .select("id");
    if (upErr) result.errors.push(upErr.message);
    else result.imported = updated?.length ?? 0;
  }

  revalidatePath("/admin/products");
  revalidatePath("/admin/orders");
  return result;
}

// ─── Sync selected orders' stock to Daraz ────────────────────────────────────

export type DarazStockSyncResult = {
  synced: number;
  skipped: { orderNumber: string; reason: string }[];
  failed: { orderNumber: string; reason: string }[];
};

/**
 * Decrement Daraz stock by the quantities sold in the selected orders. For each
 * unique Daraz item across those orders, fetches the live Daraz stock and pushes
 * `new = live − sold`, matched by SellerSku (products.sku for single-SKU items,
 * product_variants.sku for variant items). Orders without any Daraz-linked items
 * are skipped. ponytail: no synced-at tracking — re-selecting an order decrements
 * again; add a daraz_synced_at marker if double-counting ever matters.
 */
export async function syncOrdersToDaraz(orderIds: number[]): Promise<DarazStockSyncResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const result: DarazStockSyncResult = { synced: 0, skipped: [], failed: [] };
  if (orderIds.length === 0) return result;

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, order_number, order_items(product_id, variant_id, quantity)")
    .in("id", orderIds);
  if (error) throw error;

  // Collect every product/variant id we need to resolve Daraz linkage + seller sku.
  const productIds = [...new Set((orders ?? []).flatMap((o) => (o.order_items ?? []).map((i: { product_id: number | null }) => i.product_id).filter(Boolean)))];
  const variantIds = [...new Set((orders ?? []).flatMap((o) => (o.order_items ?? []).map((i: { variant_id: number | null }) => i.variant_id).filter(Boolean)))];

  const [productsRes, variantsRes] = await Promise.all([
    productIds.length > 0
      ? admin.from("products").select("id, daraz_id, sku").in("id", productIds)
      : { data: [] },
    variantIds.length > 0
      ? admin.from("product_variants").select("id, product_id, sku").in("id", variantIds)
      : { data: [] },
  ]);

  const productById = new Map<number, { daraz_id: number | null; sku: string | null }>(
    (productsRes.data ?? []).map((p: { id: number; daraz_id: number | null; sku: string | null }) => [p.id, { daraz_id: p.daraz_id, sku: p.sku }])
  );
  const variantById = new Map<number, { product_id: number; sku: string | null }>(
    (variantsRes.data ?? []).map((v: { id: number; product_id: number; sku: string | null }) => [v.id, { product_id: v.product_id, sku: v.sku }])
  );

  // Per order, per Daraz item+sku, total sold quantity.
  const soldPerOrder = new Map<
    number,
    { orderNumber: string; sold: Map<string, number>; hasDarazItem: boolean }
  >();

  for (const order of orders ?? []) {
    const entry = { orderNumber: order.order_number, hasDarazItem: false, sold: new Map<string, number>() };
    for (const item of order.order_items ?? []) {
      const product = productById.get(item.product_id);
      if (!product || product.daraz_id == null) continue;
      let sellerSku: string | null = null;
      if (item.variant_id) {
        const v = variantById.get(item.variant_id);
        if (v) sellerSku = v.sku ?? null;
      } else {
        sellerSku = product.sku ?? null;
      }
      if (!sellerSku) continue;
      entry.hasDarazItem = true;
      const qty = Number(item.quantity) || 0;
      const key = `${product.daraz_id}::${sellerSku}`;
      entry.sold.set(key, (entry.sold.get(key) ?? 0) + qty);
    }
    soldPerOrder.set(order.id, entry);
  }

  const { updateDarazStock, fetchDarazProduct } = await import("@/lib/daraz");
  for (const order of orders ?? []) {
    const entry = soldPerOrder.get(order.id);
    if (!entry?.hasDarazItem) {
      result.skipped.push({ orderNumber: entry?.orderNumber ?? order.order_number, reason: "no Daraz-linked items" });
      continue;
    }
    try {
      for (const [key, qty] of entry.sold) {
        const [darazId, sellerSku] = key.split("::");
        const live = await fetchDarazProduct(darazId);
        let newQuantity: number | null = null;
        if (live.skus.length > 0) {
          const sku = live.skus.find((s) => s.seller_sku === sellerSku);
          newQuantity = sku ? sku.stock - qty : null;
        }
        if (newQuantity == null) {
          result.failed.push({ orderNumber: entry.orderNumber, reason: `seller sku ${sellerSku} not found on item ${darazId}` });
          continue;
        }
        await updateDarazStock(darazId, sellerSku, Math.max(0, newQuantity));
      }
      result.synced++;
    } catch (err) {
      result.failed.push({
        orderNumber: entry.orderNumber,
        reason: err instanceof Error ? err.message : "Daraz sync failed",
      });
    }
  }

  return result;
}

/**
 * Per-order "Sync Stock To Daraz" — the same decrement syncOrdersToDaraz does,
 * but for a single order from a button on its row. Also records when the order's
 * stock was deducted: writes `stock_deducted_at = now()` on the first click
 * (left null before that), so the audit stamp survives even though checkout
 * already decremented the local products stock.
 */
export async function syncOrderStockToDaraz(orderId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, stock_deducted_at")
    .eq("id", orderId)
    .single();
  if (!order) return { error: "Order not found." };

  if (order.stock_deducted_at) {
    // Already synced — return the idempotent no-op so a stale button disabled
    // before the row updated can't double-decrement Daraz stock.
    return { stockDeductedAt: order.stock_deducted_at, synced: 0, skipped: [], failed: [] };
  }

  // Atomically reserve the stamp so concurrent clicks can't both decrement.
  const now = new Date().toISOString();
  const { data: reserve, error: reserveError } = await admin
    .from("orders")
    .update({ stock_deducted_at: now })
    .eq("id", orderId)
    .is("stock_deducted_at", null)
    .select("stock_deducted_at")
    .single();
  if (reserveError || !reserve) {
    // Lost the race to another in-flight click — let it own the sync.
    return { stockDeductedAt: null, synced: 0, skipped: [], failed: [] };
  }

  let result: DarazStockSyncResult;
  try {
    result = await syncOrdersToDaraz([orderId]);
  } catch (err) {
    await admin.from("orders").update({ stock_deducted_at: null }).eq("id", orderId).is("stock_deducted_at", now);
    throw err;
  }

  if (result.synced > 0) {
    return { stockDeductedAt: reserve.stock_deducted_at, ...result };
  }

  // Nothing was actually decremented (no Daraz-linked items / all failed) —
  // roll back the stamp so the button stays enabled for a retry.
  await admin.from("orders").update({ stock_deducted_at: null }).eq("id", orderId).is("stock_deducted_at", now);
  return { stockDeductedAt: null, ...result };
}
