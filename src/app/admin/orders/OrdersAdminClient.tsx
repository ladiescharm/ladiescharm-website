"use client";

import { useState, useMemo, useEffect } from "react";
import { AdminOrderCourierControls, AdminOrderStatusSelect, AdminPaymentStatusSelect, AdminReturnControls, AdminPaymentControls, AdminOrderNotes } from "./OrderActionControls";
import { syncPostExOrdersStatus, getAllOrdersAdmin, trackOrderWithPostex, deleteOrder, recalculateProductSales, boostProductSales, resetPhysicalSales, updateOrderAdminAddress, adminBulkUpdateOrderStatus, type AdminOrderAddressInput } from "../actions";
import { getPostExTrackingUrl, POSTEX_MAX_AWB_TRACKING_NUMBERS } from "@/lib/postex";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_BOOST_PARAMS,
  BOOST_PATTERNS,
  boostFormulaHint,
  validateBoostParams,
  type BoostParams,
} from "@/lib/boost";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import {
  ShoppingBag,
  Search,
  Package,
  Truck,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  RefreshCw,
  Printer,
  X,
  Loader2,
  Trash2,
  BarChart3,
  TrendingUp,
  Eraser,
  Pencil,
  Save,
  Download,
  FileText,
} from "lucide-react";
import { ProductRow } from "@/components/ui/ProductRow";
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { formatPrice, toTitleCase } from "@/lib/utils";
import type { CartItem, SelectedCustomizations } from "@/lib/types";
import { calculateShippingCost, DEFAULT_SHIPPING_CONFIG } from "@/lib/shipping";
import {
  ADMIN_MANUAL_ORDER_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ReturnStatus,
} from "@/lib/order-state-machine";

export type AdminOrderItem = {
  id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string | null;
  product_options: Record<string, string> | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  discount_amount?: number | null;
  stock_deducted_at?: string | null;
  products?: {
    price: number | null;
    cost: number | null;
    weight: number | null;
    weight_unit: string | null;
    slug: string | null;
    product_images?: { image_url: string }[] | null;
  } | null;
  product_variants?: {
    price: number | null;
    cost: number | null;
    weight: number | null;
    weight_unit: string | null;
    variant_images?: { image_url: string; sort_order?: number | null }[] | null;
  } | null;
};

export type AdminOrderRow = {
  id: number;
  order_number: string;
  customer_id: string | null;
  contact_email: string | null;
  contact_phone: string;
  shipping_name: string;
  shipping_address: string;
  shipping_city: string;
  shipping_state: string | null;
  shipping_country: string | null;
  notes: string | null;
  admin_notes?: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  total: number;
  status: OrderStatus;
  tracking_number: string | null;
  postex_status: string | null;
  stock_deducted_at?: string | null;
  created_at: string;
  order_items?: AdminOrderItem[] | null;
  returns?: { id: number; status: ReturnStatus; reason: string | null; created_at: string }[] | null;
};

interface OrdersAdminClientProps {
  initialOrders: AdminOrderRow[];
  /** Per-order packing charge deducted from profit (see settings). */
  packingCharge: number;
}

const TABS = [
  { id: "all", label: "All Orders" },
  { id: "confirmed", label: "Confirmed" },
  { id: "processing", label: "Processing" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
  { id: "returns", label: "Returns / Refunds" },
  { id: "cancelled", label: "Cancelled" },
];

function matchesTab(order: AdminOrderRow, tabId: string) {
  if (tabId === "all") return true;
  if (tabId === "confirmed") return order.status === "confirmed";
  if (tabId === "processing") return order.status === "processing";
  if (tabId === "shipped") return order.status === "shipped";
  if (tabId === "delivered") return order.status === "delivered";
  if (tabId === "returns") return ["return_requested", "returned"].includes(order.status) || order.payment_status === "refund_pending";
  if (tabId === "cancelled") return ["cancelled_by_admin", "cancelled_by_customer"].includes(order.status);
  return true;
}

// ── Status pill ──────────────────────────────────────────────────────────
// One badge instead of two separate boxed "Payment" / "Order" pills — the
// order status carries the color, payment only earns its own chip when it
// needs attention (refund pending).

const STATUS_STYLES: Record<string, string> = {
  confirmed: "bg-info-soft text-info border-info-border",
  processing: "bg-warning-soft text-warning border-warning-border",
  shipped: "bg-indigo-soft text-indigo border-indigo-border",
  delivered: "bg-success-soft text-success border-success-border",
  return_requested: "bg-warning-soft text-warning border-warning-border",
  returned: "bg-warning-soft text-warning border-warning-border",
  cancelled_by_admin: "bg-danger-soft text-danger border-danger-border",
  cancelled_by_customer: "bg-danger-soft text-danger border-danger-border",
};

function StatusPill({ order }: { order: AdminOrderRow }) {
  const style = STATUS_STYLES[order.status] || "bg-muted text-muted-foreground border-border";
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${style}`}>
        {toTitleCase(order.status.replace(/_/g, " "))}
      </span>
      {order.payment_status === "refund_pending" && (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-danger-soft text-danger border-danger-border whitespace-nowrap">
          Refund Pending
        </span>
      )}
    </div>
  );
}

function AdminOrderAddressEditor({
  order,
  editing,
  onEditingChange,
  onUpdate,
}: {
  order: AdminOrderRow;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<AdminOrderAddressInput>(() => ({
    shipping_name: order.shipping_name,
    contact_phone: order.contact_phone,
    contact_email: order.contact_email ?? "",
    shipping_address: order.shipping_address,
    shipping_city: order.shipping_city,
    shipping_state: order.shipping_state ?? "",
    shipping_country: order.shipping_country ?? "PK",
  }));

  const setField = (field: keyof AdminOrderAddressInput, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const result = await updateOrderAdminAddress(order.id, form);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      onUpdate(result.orderPatch ?? form);
      onEditingChange(false);
      toast.success("Delivery address updated.");
    } catch {
      toast.error("Failed to save the delivery address.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="text-xs text-foreground grid sm:grid-cols-2 gap-x-6 gap-y-1">
        <p>{order.shipping_name} · {order.contact_phone}</p>
        <p className="text-muted-foreground">{order.contact_email || "No email on file"}</p>
        <p className="sm:col-span-2">{order.shipping_address}, {order.shipping_city}, {order.shipping_state || "PK"}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["shipping_name", "Name"],
          ["contact_phone", "Phone"],
          ["contact_email", "Email"],
          ["shipping_city", "City"],
          ["shipping_state", "Province"],
          ["shipping_country", "Country"],
        ] as const).map(([field, label]) => (
          <label key={field} className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
            <Input
              value={form[field]}
              onChange={(event) => setField(field, event.target.value)}
              className="h-8 text-xs"
              type={field === "contact_email" ? "email" : "text"}
            />
          </label>
        ))}
      </div>
      <label className="block space-y-1">
        <span className="text-[11px] font-medium text-muted-foreground">Address</span>
        <textarea
          value={form.shipping_address}
          onChange={(event) => setField("shipping_address", event.target.value)}
          className="flex min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          rows={2}
        />
      </label>
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onEditingChange(false)} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Save className="mr-1.5 size-3.5" />}
          Save address
        </Button>
      </div>
    </div>
  );
}

// ── Pricing sanity check ─────────────────────────────────────────────────
// Was three near-identical inline calculations spread across the file.
// Now one helper: it just tells you whether the stored total looks right,
// instead of printing every intermediate number.

type PricingCheck = {
  weightLabel: string;
  zoneLabel: string;
  estimatedTotal: number;
  mismatch: boolean;
};

function checkOrderPricing(order: AdminOrderRow): PricingCheck | null {
  const items = order.order_items || [];
  let totalWeight = 0;
  let recalcSubtotal = 0;

  items.forEach((i: AdminOrderItem) => {
    const weight = i.product_variants?.weight ?? i.products?.weight;
    const unit = i.product_variants?.weight_unit ?? i.products?.weight_unit ?? "kg";
    totalWeight += (unit === "g" ? (weight ?? 0) / 1000 : weight ?? 0) * (i.quantity || 1);

    const price = i.product_variants?.price ?? i.products?.price;
    if (price != null) recalcSubtotal += price * (i.quantity || 1);
  });

  if (totalWeight <= 0) return null;

  const breakdown = calculateShippingCost({
    cartSubtotal: recalcSubtotal || Number(order.subtotal) || 0,
    weightKg: totalWeight,
    destCity: order.shipping_city,
    destProvince: order.shipping_state ?? "",
    config: DEFAULT_SHIPPING_CONFIG,
  });

  const itemsTotal = Math.ceil(recalcSubtotal || Number(order.subtotal) || 0);
  const shippingEstimate = Math.ceil(breakdown.subtotalBeforeTax + breakdown.salesTax);
  const estimatedTotal = itemsTotal + shippingEstimate;

  return {
    weightLabel: totalWeight < 1 ? `${Math.round(totalWeight * 1000)}g` : `${totalWeight.toFixed(2)}kg`,
    zoneLabel: toTitleCase(breakdown.zone.replace(/_/g, " ")),
    estimatedTotal,
    mismatch: Math.abs(estimatedTotal - Number(order.total)) > 1,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getOrderItemImage(item: AdminOrderItem): string | null {
  const variantImages = item.product_variants?.variant_images
    ?.slice()
    ?.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    ?.map((vi) => vi.image_url);
  return (variantImages && variantImages[0]) || item.products?.product_images?.[0]?.image_url || null;
}

function buildPackingSlipsHtml(targetOrders: AdminOrderRow[]): string {
  const slipsHtml = targetOrders
    .map((order) => {
      const items = order.order_items ?? [];
      const totalQty = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
      const dateStr = new Date(order.created_at).toLocaleDateString("en-PK", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const paymentBadge =
        order.payment_method === "cod"
          ? `Cash on Delivery — Collect ${formatPrice(order.total)}`
          : `Paid Online (${toTitleCase(order.payment_status.replace(/_/g, " "))})`;

      const rowsHtml = items
        .map((item) => {
          const img = getOrderItemImage(item);
          const safeImg =
            img && (img.startsWith("https://") || img.startsWith("http://") || img.startsWith("/"))
              ? `<img src="${escapeHtml(img)}" alt="" class="thumb" />`
              : `<div class="thumb placeholder">No img</div>`;
          const opts = item.product_options
            ? Object.entries(item.product_options)
                .filter(([, v]) => Boolean(v))
                .map(([k, v]) => `${escapeHtml(toTitleCase(k))}: ${escapeHtml(String(v))}`)
                .join(" · ")
            : "";

          return `
            <tr>
              <td>
                <div class="item-cell">
                  ${safeImg}
                  <div>
                    <div class="item-name">${escapeHtml(item.product_name ?? "Product")}</div>
                    ${opts ? `<div class="item-opts">${opts}</div>` : ""}
                  </div>
                </div>
              </td>
              <td class="num">${item.quantity}</td>
              <td class="num">${escapeHtml(formatPrice(item.unit_price))}</td>
              <td class="num">${escapeHtml(formatPrice(item.total_price))}</td>
            </tr>
          `;
        })
        .join("");

      return `
        <article class="slip">
          <header class="slip-header">
            <div>
              <div class="brand">Ladies Charm</div>
              <div class="subtitle">Packing Slip · Handcrafted Jewelry &amp; Craft Supplies</div>
            </div>
            <div class="order-meta">
              <div class="order-num">#${escapeHtml(order.order_number)}</div>
              <div class="muted">Date: ${escapeHtml(dateStr)}</div>
              ${order.tracking_number ? `<div class="muted">PostEx AWB: <strong>${escapeHtml(order.tracking_number)}</strong></div>` : ""}
            </div>
          </header>

          <section class="grid">
            <div class="box">
              <div class="box-title">Ship To</div>
              <div><strong>${escapeHtml(order.shipping_name)}</strong></div>
              <div>${escapeHtml(order.contact_phone)}</div>
              <div>${escapeHtml(order.shipping_address)}</div>
              <div>${escapeHtml(order.shipping_city)}${order.shipping_state ? `, ${escapeHtml(order.shipping_state)}` : ""}</div>
            </div>
            <div class="box">
              <div class="box-title">Payment &amp; Summary</div>
              <div class="badge">${escapeHtml(paymentBadge)}</div>
              <div class="muted" style="margin-top:8px;">Items: ${totalQty}</div>
              <div class="muted">Order Status: ${escapeHtml(toTitleCase(order.status.replace(/_/g, " ")))}</div>
            </div>
          </section>

          ${order.notes ? `<div class="note"><strong>Customer Note:</strong> ${escapeHtml(order.notes)}</div>` : ""}

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th class="num">Qty</th>
                <th class="num">Unit Price</th>
                <th class="num">Total</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <footer class="totals">
            <div><span>Subtotal</span><span>${escapeHtml(formatPrice(order.subtotal))}</span></div>
            <div><span>Shipping</span><span>${escapeHtml(formatPrice(order.shipping_cost))}</span></div>
            ${Number(order.discount_amount) > 0 ? `<div><span>Discount</span><span>−${escapeHtml(formatPrice(order.discount_amount))}</span></div>` : ""}
            <div class="grand"><span>Total</span><span>${escapeHtml(formatPrice(order.total))}</span></div>
          </footer>
        </article>
      `;
    })
    .join("");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Packing Slips (${targetOrders.length}) — Ladies Charm</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #141214; margin: 0; padding: 24px; background: #fff; }
    .print-bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; }
    .print-btn { background: #6E1D3B; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 13px; }
    .slip { max-width: 780px; margin: 0 auto 32px; border: 1px solid #E6E2DC; border-radius: 12px; padding: 24px; page-break-after: always; }
    .slip:last-child { page-break-after: auto; }
    .slip-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #6E1D3B; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { font-size: 22px; font-weight: 700; color: #6E1D3B; }
    .subtitle { font-size: 12px; color: #665F63; margin-top: 2px; }
    .order-meta { text-align: right; font-size: 12px; }
    .order-num { font-family: ui-monospace, monospace; font-size: 16px; font-weight: 700; }
    .muted { color: #665F63; margin-top: 2px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
    .box { border: 1px solid #ECE8E2; border-radius: 8px; padding: 12px; font-size: 13px; line-height: 1.5; }
    .box-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #7a7076; font-weight: 700; margin-bottom: 6px; }
    .badge { display: inline-block; background: #F6ECEF; color: #6E1D3B; border: 1px solid #E4CBD3; border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; }
    .note { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px 12px; font-size: 12px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #7a7076; border-bottom: 1px solid #E6E2DC; padding: 8px 6px; }
    td { padding: 10px 6px; border-bottom: 1px solid #F2EFEA; vertical-align: middle; }
    .num { text-align: right; white-space: nowrap; }
    .item-cell { display: flex; align-items: center; gap: 10px; }
    .thumb { width: 42px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid #ECE8E2; flex-shrink: 0; }
    .thumb.placeholder { display: flex; align-items: center; justify-content: center; font-size: 10px; color: #999; background: #FAF9F7; }
    .item-name { font-weight: 600; }
    .item-opts { font-size: 11px; color: #665F63; margin-top: 2px; }
    .totals { margin-left: auto; width: 260px; font-size: 13px; }
    .totals > div { display: flex; justify-content: space-between; padding: 3px 0; }
    .totals .grand { border-top: 1.5px solid #141214; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 15px; }
    @media print {
      body { padding: 0; }
      .print-bar { display: none; }
      .slip { border: none; margin: 0; max-width: none; padding: 12mm; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print Packing Slips</button>
  </div>
  ${slipsHtml}
  <script>window.addEventListener('load', () => { setTimeout(() => window.print(), 200); });</script>
</body>
</html>`;
}

export function OrdersAdminClient({ initialOrders, packingCharge }: OrdersAdminClientProps) {
  const [orders, setOrders] = useState<AdminOrderRow[]>(initialOrders);
  const [isSyncingPostEx, setIsSyncingPostEx] = useState(false);
  const [activeTab, setActiveTab] = useState("confirmed");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedOrders, setExpandedOrders] = useState<Set<number>>(new Set());
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>("processing");
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [isPrintingAwb, setIsPrintingAwb] = useState(false);
  const [salesAction, setSalesAction] = useState<null | "recalc" | "boost" | "reset">(null);
  const [pendingSalesAction, setPendingSalesAction] = useState<null | "recalc" | "boost" | "reset">(null);
  const [boostParams, setBoostParams] = useState<BoostParams>(DEFAULT_BOOST_PARAMS);
  const [boostSeedStr, setBoostSeedStr] = useState("");

  const boostInput: BoostParams = useMemo(
    () => ({ ...boostParams, seed: boostSeedStr === "" ? undefined : Number(boostSeedStr) }),
    [boostParams, boostSeedStr]
  );
  const boostValidationError = validateBoostParams(boostInput);

  const runSalesAction = async (kind: "recalc" | "boost" | "reset") => {
    setPendingSalesAction(kind);
    try {
      if (kind === "boost") {
        const res = await boostProductSales(boostInput);
        if (res.errors.length > 0) {
          toast.error(`${res.errors.length} product(s) failed — ${res.errors[0]}`);
        } else {
          toast.success(
            `Boosted ${res.imported} product(s) — +${res.totalPhysical.toLocaleString()} physical units (avg ${res.avgPhysical.toLocaleString()}, seed ${res.seed})`
          );
        }
      } else if (kind === "reset") {
        const res = await resetPhysicalSales();
        if (res.errors.length > 0) {
          toast.error(`${res.errors.length} product(s) failed — ${res.errors[0]}`);
        } else {
          toast.success(`Physical sales removed from ${res.imported} product(s)`);
        }
      } else {
        const res = await recalculateProductSales();
        if (res.errors.length > 0) {
          toast.error(`${res.errors.length} product(s) failed — ${res.errors[0]}`);
        } else {
          toast.success(`Sales recalculated for ${res.imported} product(s) from delivered orders`);
        }
      }
    } catch {
      toast.error(
        kind === "recalc" ? "Failed to recalculate product sales." : kind === "reset" ? "Failed to reset physical sales." : "Failed to boost product sales."
      );
    } finally {
      setPendingSalesAction(null);
      setSalesAction(null);
    }
  };

  const handleDeleteOrder = async (orderId: number) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      next.delete(orderId);
      return next;
    });
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      next.delete(orderId);
      return next;
    });
  };

  const handleSyncPostEx = async (showToast = true) => {
    setIsSyncingPostEx(true);
    try {
      const res = await syncPostExOrdersStatus();
      if (res.success) {
        const freshOrders = await getAllOrdersAdmin();
        setOrders(freshOrders);
        if (showToast) {
          toast.success(
            res.updatedCount && res.updatedCount > 0
              ? `Synced ${res.updatedCount} order status updates from PostEx!`
              : "PostEx order statuses are up to date."
          );
        }
      }
    } catch {
      if (showToast) toast.error("Failed to sync PostEx order status.");
    } finally {
      setIsSyncingPostEx(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await syncPostExOrdersStatus();
        if (!cancelled && res.success) {
          const freshOrders = await getAllOrdersAdmin();
          setOrders(freshOrders);
        }
      } catch {
        // Silent on mount — the manual Sync button surfaces errors.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleExpand = (id: number) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${label} to clipboard!`);
  };

  const toggleOrderSelection = (orderId: number) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const handlePrintAirwayBills = async (trackingNumbers: (string | null)[]) => {
    const cleaned = trackingNumbers.filter(Boolean) as string[];
    if (cleaned.length === 0) return;

    if (cleaned.length > POSTEX_MAX_AWB_TRACKING_NUMBERS) {
      toast.error(`PostEx allows a maximum of ${POSTEX_MAX_AWB_TRACKING_NUMBERS} tracking numbers per airway bill.`);
      return;
    }

    setIsPrintingAwb(true);
    const toastId = toast.loading(cleaned.length > 1 ? `Generating ${cleaned.length} airway bills...` : "Generating airway bill...");
    try {
      const query = cleaned.map((t) => encodeURIComponent(t)).join(",");
      const res = await fetch(`/api/admin/postex/airway-bill?trackingNumbers=${query}`);

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to generate airway bill.", { id: toastId });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      toast.success("Airway bill ready — opened in a new tab.", { id: toastId });
      setSelectedOrderIds(new Set());
    } catch {
      toast.error("Failed to generate airway bill.", { id: toastId });
    } finally {
      setIsPrintingAwb(false);
    }
  };

  const handlePrintPackingSlips = (targetOrders: AdminOrderRow[]) => {
    if (targetOrders.length === 0) return;
    const win = window.open("", "_blank", "width=920,height=780");
    if (!win) {
      toast.error("Please allow popups to print packing slips.");
      return;
    }
    win.document.open();
    win.document.write(buildPackingSlipsHtml(targetOrders));
    win.document.close();
  };

  const handleBulkApplyStatus = async () => {
    if (selectedOrderIds.size === 0) return;
    setIsBulkUpdating(true);
    try {
      const res = await adminBulkUpdateOrderStatus(Array.from(selectedOrderIds), bulkStatus);
      if (res.patches.length > 0) {
        const patchMap = new Map(res.patches.map((p) => [p.id, p.patch]));
        setOrders((prev) =>
          prev.map((o) => {
            const patch = patchMap.get(o.id);
            return patch ? { ...o, ...(patch as Partial<AdminOrderRow>) } : o;
          })
        );
      }
      if (res.updatedCount > 0) {
        const label =
          ADMIN_MANUAL_ORDER_STATUSES.find((s) => s.value === bulkStatus)?.label ?? bulkStatus;
        toast.success(`Updated ${res.updatedCount} order${res.updatedCount > 1 ? "s" : ""} to ${label}.`);
      }
      if (res.errors.length > 0) {
        toast.error(`${res.errors.length} order(s) skipped: ${res.errors[0]}`);
      } else if (res.updatedCount > 0) {
        setSelectedOrderIds(new Set());
      } else {
        toast.info("Selected orders already have that status.");
      }
    } catch {
      toast.error("Bulk status update failed.");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const handleOrderUpdate = (orderId: number, fields: object) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...(fields as Partial<AdminOrderRow>) } : o)));
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesTab(order, activeTab)) return false;
      if (!q) return true;

      return (
        order.order_number?.toLowerCase().includes(q) ||
        order.shipping_name?.toLowerCase().includes(q) ||
        order.contact_phone?.toLowerCase().includes(q) ||
        order.contact_email?.toLowerCase().includes(q) ||
        order.shipping_city?.toLowerCase().includes(q) ||
        order.tracking_number?.toLowerCase().includes(q) ||
        order.order_items?.some((i: AdminOrderItem) => i.product_name?.toLowerCase().includes(q))
      );
    });
  }, [orders, activeTab, searchQuery]);

  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedOrderIds.has(o.id)),
    [orders, selectedOrderIds]
  );
  const selectedTrackingNumbers = useMemo(
    () => selectedOrders.map((o) => o.tracking_number).filter((t): t is string => Boolean(t)),
    [selectedOrders]
  );
  const allFilteredSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedOrderIds.has(o.id));

  const handleToggleSelectAllFiltered = () => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const o of filteredOrders) next.delete(o.id);
      } else {
        for (const o of filteredOrders) next.add(o.id);
      }
      return next;
    });
  };

  const handleExportCsv = () => {
    const exportList = selectedOrderIds.size > 0 ? selectedOrders : filteredOrders;
    if (exportList.length === 0) {
      toast.info("No orders to export.");
      return;
    }

    const headers = [
      "Order Number",
      "Date",
      "Status",
      "Payment Method",
      "Payment Status",
      "Customer Name",
      "Phone",
      "Email",
      "City",
      "Province",
      "Address",
      "Tracking Number",
      "Subtotal",
      "Shipping",
      "Discount",
      "Total",
      "Items",
    ];

    const rows = exportList.map((order) => {
      const itemsText = (order.order_items ?? [])
        .map((item) => {
          const opts = item.product_options
            ? Object.entries(item.product_options)
                .filter(([, v]) => Boolean(v))
                .map(([k, v]) => `${k}: ${v}`)
                .join(", ")
            : "";
          return `${item.product_name ?? "Item"} x${item.quantity}${opts ? ` (${opts})` : ""}`;
        })
        .join(" | ");

      return [
        csvCell(order.order_number),
        csvCell(new Date(order.created_at).toISOString()),
        csvCell(order.status),
        csvCell(order.payment_method),
        csvCell(order.payment_status),
        csvCell(order.shipping_name),
        csvCell(order.contact_phone),
        csvCell(order.contact_email ?? ""),
        csvCell(order.shipping_city),
        csvCell(order.shipping_state ?? ""),
        csvCell(order.shipping_address),
        csvCell(order.tracking_number ?? ""),
        csvCell(order.subtotal),
        csvCell(order.shipping_cost),
        csvCell(order.discount_amount),
        csvCell(order.total),
        csvCell(itemsText),
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${exportList.length} order${exportList.length > 1 ? "s" : ""} to CSV.`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <AdminPageHeader
        title="Order Management"
        subtitle="Manage customer orders, track PostEx shipments, and handle manual refunds."
      />

      <div className="px-6 py-8 md:px-8 space-y-8">
      {/* ── Toolbar (matches /products /categories /discounts pattern) ─────── */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => handleSyncPostEx(true)}
          disabled={isSyncingPostEx}
        >
          <RefreshCw className={`w-3.5 h-3.5 text-primary ${isSyncingPostEx ? "animate-spin" : ""}`} />
          {isSyncingPostEx ? "Syncing PostEx..." : "Sync PostEx"}
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => setSalesAction("recalc")}
          disabled={pendingSalesAction !== null}
        >
          <BarChart3 className="w-3.5 h-3.5 text-primary" />
          Recalculate Product Sales
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => setSalesAction("boost")}
          disabled={pendingSalesAction !== null}
        >
          <TrendingUp className="w-3.5 h-3.5 text-primary" />
          Boost Sales (Random)
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => setSalesAction("reset")}
          disabled={pendingSalesAction !== null}
        >
          <Eraser className="w-3.5 h-3.5 text-primary" />
          Remove Physical Sales
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="gap-2 ml-auto"
          onClick={handleExportCsv}
        >
          <Download className="w-3.5 h-3.5 text-primary" />
          Export CSV{selectedOrderIds.size > 0 ? ` (${selectedOrderIds.size})` : ""}
        </Button>
      </div>

      <AlertDialog open={salesAction !== null} onOpenChange={(open) => !open && setSalesAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {salesAction === "recalc" && "Recalculate product sales?"}
              {salesAction === "boost" && "Boost product sales?"}
              {salesAction === "reset" && "Remove physical sales?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {salesAction === "recalc" &&
                "Overwrites sales_count for every product with units sold in delivered web orders. Daraz and physical sales counts are left untouched."}
              {salesAction === "boost" &&
                "Overwrites physical_sales_count for every product. Seed it for reproducible runs — same seed and settings give identical numbers."}
              {salesAction === "reset" &&
                "Sets physical_sales_count to 0 for every product, removing the visual boost. Real web and Daraz sales stay untouched, and you can re-boost anytime."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {salesAction === "boost" && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Distribution pattern</span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BOOST_PATTERNS.map((p) => (
                    <button
                      type="button"
                      key={p.value}
                      onClick={() => setBoostParams((bp) => ({ ...bp, pattern: p.value }))}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        boostParams.pattern === p.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      <span className="block text-sm font-medium">{p.label}</span>
                      <span className="block text-[11px] leading-snug opacity-80">{p.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="boost-min" className="text-xs">Min base</Label>
                  <Input
                    id="boost-min"
                    type="number"
                    min={0}
                    value={boostParams.minBase}
                    onChange={(e) => setBoostParams((bp) => ({ ...bp, minBase: Number(e.target.value) }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="boost-max" className="text-xs">Max base</Label>
                  <Input
                    id="boost-max"
                    type="number"
                    min={0}
                    value={boostParams.maxBase}
                    onChange={(e) => setBoostParams((bp) => ({ ...bp, maxBase: Number(e.target.value) }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="boost-mult" className="text-xs">Multiplier</Label>
                  <Input
                    id="boost-mult"
                    type="number"
                    min={0}
                    step={0.05}
                    value={boostParams.multiplier}
                    onChange={(e) => setBoostParams((bp) => ({ ...bp, multiplier: Number(e.target.value) }))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="boost-seed" className="text-xs">Seed</Label>
                <Input
                  id="boost-seed"
                  type="number"
                  min={0}
                  placeholder="Random each run"
                  value={boostSeedStr}
                  onChange={(e) => setBoostSeedStr(e.target.value)}
                />
              </div>

              {boostValidationError ? (
                <p className="text-xs text-destructive" aria-live="polite">
                  {boostValidationError === "minBase" && "Min base must be a number ≥ 0."}
                  {boostValidationError === "maxBase" && "Max base must be ≥ min base."}
                  {boostValidationError === "multiplier" && "Multiplier must be a number ≥ 0."}
                  {boostValidationError === "pattern" && "Pick a valid pattern."}
                  {boostValidationError === "seed" && "Seed must be a whole number ≥ 0."}
                </p>
              ) : (
                <p className="font-mono text-xs text-primary">{boostFormulaHint(boostInput)}</p>
              )}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingSalesAction !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pendingSalesAction !== null || (salesAction === "boost" && boostValidationError !== null)}
              onClick={() => salesAction && runSalesAction(salesAction)}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {pendingSalesAction && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {salesAction === "recalc" && "Recalculate"}
              {salesAction === "boost" && "Boost"}
              {salesAction === "reset" && "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Controls: Tabs & Search ──────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
            <TabsList className="w-full justify-start overflow-x-auto scrollbar-none">
              {TABS.map((tab) => (
                <TabsTrigger key={tab.id} value={tab.id} className="whitespace-nowrap">
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search orders, phone, tracking..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-9 text-xs"
            />
          </div>
        </div>
      </div>

      {filteredOrders.length > 0 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <Checkbox
              checked={allFilteredSelected}
              onCheckedChange={handleToggleSelectAllFiltered}
            />
            <span>
              {allFilteredSelected
                ? `Deselect all (${filteredOrders.length})`
                : `Select all ${filteredOrders.length} visible`}
            </span>
          </label>
          <span>{filteredOrders.length} order{filteredOrders.length === 1 ? "" : "s"}</span>
        </div>
      )}

      {/* ── Bulk Actions Bar — appears once one or more orders are selected ── */}
      {selectedOrderIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-muted/20 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <p className="text-xs font-medium text-foreground">
              {selectedOrderIds.size} order{selectedOrderIds.size > 1 ? "s" : ""} selected
              {selectedTrackingNumbers.length > POSTEX_MAX_AWB_TRACKING_NUMBERS && (
                <span className="text-destructive"> · max {POSTEX_MAX_AWB_TRACKING_NUMBERS} AWB per print</span>
              )}
            </p>
            <button
              type="button"
              onClick={() => setSelectedOrderIds(new Set())}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Select
                value={bulkStatus}
                onValueChange={(val) => setBulkStatus(val as OrderStatus)}
                disabled={isBulkUpdating}
              >
                <SelectTrigger size="sm" className="w-44 bg-card text-xs">
                  <SelectValue placeholder="Bulk status" />
                </SelectTrigger>
                <SelectContent position="popper" align="end">
                  {ADMIN_MANUAL_ORDER_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value} className="text-xs">
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBulkApplyStatus}
                disabled={isBulkUpdating}
                className="text-xs"
              >
                {isBulkUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                Apply
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handlePrintPackingSlips(selectedOrders)}
              className="gap-1.5 text-xs"
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              Packing Slips
            </Button>

            <button
              type="button"
              onClick={() => handlePrintAirwayBills(selectedTrackingNumbers)}
              disabled={
                isPrintingAwb ||
                selectedTrackingNumbers.length === 0 ||
                selectedTrackingNumbers.length > POSTEX_MAX_AWB_TRACKING_NUMBERS
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-foreground bg-primary rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              Print AWB ({selectedTrackingNumbers.length})
            </button>
          </div>
        </div>
      )}

      {/* ── Orders List ──────────────────────────────────────────────────── */}
      {filteredOrders.length === 0 ? (
        <Empty>
          <EmptyMedia variant="icon">
            <ShoppingBag className="size-4" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>No orders found</EmptyTitle>
            <EmptyDescription>Try adjusting your filters or search terms.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              isExpanded={expandedOrders.has(order.id)}
              isSelected={selectedOrderIds.has(order.id)}
              isPrintingAwb={isPrintingAwb}
              onToggleExpand={() => toggleExpand(order.id)}
              onToggleSelect={() => toggleOrderSelection(order.id)}
              onPrintOne={() => handlePrintAirwayBills([order.tracking_number])}
              onPrintPackingSlip={() => handlePrintPackingSlips([order])}
              onCopy={copyToClipboard}
              onUpdate={(fields) => handleOrderUpdate(order.id, fields)}
              onDelete={() => handleDeleteOrder(order.id)}
              packingCharge={packingCharge}
            />
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

// ── One order row ────────────────────────────────────────────────────────
// Collapsed: just enough to triage — who, what, status, total. Everything
// actionable (courier buttons, return handling, payment, notes, the full
// item list, address) lives behind the expand toggle instead of being
// crammed into the card at all times.

function OrderRow({
  order,
  isExpanded,
  isSelected,
  isPrintingAwb,
  onToggleExpand,
  onToggleSelect,
  onPrintOne,
  onPrintPackingSlip,
  onCopy,
  onUpdate,
  onDelete,
  packingCharge,
}: {
  order: AdminOrderRow;
  isExpanded: boolean;
  isSelected: boolean;
  isPrintingAwb: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onPrintOne: () => void;
  onPrintPackingSlip: () => void;
  onCopy: (text: string, label: string) => void;
  onUpdate: (fields: object) => void;
  onDelete: () => void;
  packingCharge: number;
}) {
  const items = order.order_items || [];
  const trackingUrl = order.tracking_number ? getPostExTrackingUrl(order.tracking_number) : null;
  const pricingCheck = useMemo(() => checkOrderPricing(order), [order]);
  const [editingAddress, setEditingAddress] = useState(false);
  const allCostsKnown = items.every((i) => (i.product_variants?.cost ?? i.products?.cost) != null);
  const totalCost = allCostsKnown
    ? items.reduce((sum, i) => sum + (i.product_variants?.cost ?? i.products?.cost ?? 0) * (i.quantity || 0), 0)
    : null;
  const orderProfit =
    totalCost != null
      ? Math.round((order.subtotal - order.discount_amount - totalCost - packingCharge) * 100) / 100
      : null;

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden transition-colors hover:border-foreground/15">
      {/* ── Collapsed summary row ───────────────────────────────────────── */}
      <button
        type="button"
        onClick={onToggleExpand}
        className="w-full p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={isSelected}
              onCheckedChange={onToggleSelect}
              title="Select order for bulk actions, packing slips, CSV, or AWB"
              className="shrink-0"
            />
          </span>
          <div className="w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-semibold text-sm text-foreground">#{order.order_number}</span>
              <span className="text-xs text-muted-foreground">
                {new Date(order.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              <span className="text-foreground font-medium">{order.shipping_name}</span> · {order.contact_phone}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 pl-13 sm:pl-0">
          <StatusPill order={order} />

          <span className="text-xs text-muted-foreground hidden md:inline-flex items-center gap-1">
            {order.tracking_number ? (
              <>
                <Truck className="w-3.5 h-3.5 text-primary" />
                <span className="font-mono">{order.tracking_number}</span>
              </>
            ) : (
              "Not booked"
            )}
          </span>

          <p className="text-sm font-semibold text-foreground tabular-nums">{formatPrice(order.total)}</p>

          <span className="p-1.5 text-muted-foreground rounded-full">
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {!isExpanded && order.returns && order.returns.length > 0 && (
        <div className="px-5 pb-3 -mt-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-warning bg-warning-soft border border-warning-border rounded-full px-2 py-0.5">
            Return: {order.returns[0].status}
          </span>
        </div>
      )}

      {/* ── Expanded detail ─────────────────────────────────────────────── */}
      {isExpanded && (
        <div className="border-t border-border p-5 space-y-5">
          {/* Manual Status & Payment Status */}
          <section
            onClick={(e) => e.stopPropagation()}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-2.5 bg-muted/20"
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Order
                </span>
                <AdminOrderStatusSelect order={order} onUpdate={onUpdate} />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Payment
                </span>
                <AdminPaymentStatusSelect order={order} onUpdate={onUpdate} />
              </div>
            </div>

            <button
              type="button"
              onClick={onPrintPackingSlip}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-foreground bg-card border border-border rounded-md hover:bg-muted transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              Packing Slip
            </button>
          </section>

          {/* Courier */}
          <section className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-primary" />
                Courier
              </p>
              {order.tracking_number && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <a
                    href={trackingUrl || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono font-semibold text-primary hover:underline flex items-center gap-1"
                  >
                    {order.tracking_number}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        const res = await trackOrderWithPostex(order.tracking_number!);
                        if (!res.success) throw new Error(res.error ?? "Tracking failed");
                        const latest = res.statusHistory?.[res.statusHistory.length - 1];
                        toast.success(latest ? `${order.order_number}: ${latest.transactionStatusMessage}` : `${order.order_number}: ${res.orderStatus ?? "No status data"}`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Tracking failed");
                      }
                    }}
                    className="font-semibold text-muted-foreground hover:text-foreground border border-border rounded-full px-2 py-0.5 transition-colors"
                  >
                    Refresh status
                  </button>
                  {order.postex_status && <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">{order.postex_status}</span>}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPrintOne();
                    }}
                    disabled={isPrintingAwb}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium text-foreground bg-card border border-border rounded-md hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5 text-primary" />
                    Print AWB
                  </button>
                </div>
              )}
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              <AdminOrderCourierControls order={order} onUpdate={onUpdate} />
            </div>
          </section>

          {/* Return, if one exists */}
          {order.returns && order.returns.length > 0 && (
            <section onClick={(e) => e.stopPropagation()}>
              <AdminReturnControls order={order} onUpdate={onUpdate} />
            </section>
          )}

          {/* Delivery — customer + address in one place */}
          <section className="rounded-xl border border-border p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Delivery</p>
              <div className="flex items-center gap-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopy(
                      `${order.shipping_name}\nPhone: ${order.contact_phone}\nEmail: ${order.contact_email || "N/A"}\nAddress: ${order.shipping_address}, ${order.shipping_city}, ${order.shipping_state}`,
                      "Customer Details"
                    );
                  }}
                  className="text-[10px] font-medium text-primary hover:text-accent-foreground flex items-center gap-1 transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingAddress(true);
                  }}
                  className="text-[10px] font-medium text-primary hover:text-accent-foreground flex items-center gap-1 transition-colors"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
              </div>
            </div>
            <AdminOrderAddressEditor
              key={editingAddress ? "editing" : "display"}
              order={order}
              editing={editingAddress}
              onEditingChange={setEditingAddress}
              onUpdate={onUpdate}
            />
            {!editingAddress && pricingCheck && (
              <p className="text-xs text-muted-foreground">
                {pricingCheck.weightLabel} · {pricingCheck.zoneLabel} zone
              </p>
            )}
            {order.notes && (
              <p className="text-[11px] bg-muted/50 p-2 rounded-lg border border-border text-foreground">
                <span className="font-medium">Customer note:</span> {order.notes}
              </p>
            )}
          </section>

          {/* Payment */}
          <section className="rounded-xl border border-border p-4 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Payment</p>
              <div onClick={(e) => e.stopPropagation()}>
                <AdminPaymentControls order={order} onUpdate={onUpdate} />
              </div>
            </div>
            <div className="text-xs text-foreground space-y-1">
              <p>
                <span className="text-muted-foreground">Method:</span>{" "}
                {order.payment_method === "cod" ? "Cash on Delivery" : "Online Payment (RapidPay)"}
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="text-muted-foreground">Status:</span> {toTitleCase(order.payment_status.replace(/_/g, " "))}
              </p>
              <p>
                <span className="text-muted-foreground">Subtotal</span> {formatPrice(order.subtotal)}
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="text-muted-foreground">Shipping</span> {formatPrice(order.shipping_cost)}
                {Number(order.discount_amount) > 0 && (
                  <>
                    <span className="mx-1.5 text-muted-foreground">·</span>
                    <span className="text-success">Discount −{formatPrice(order.discount_amount)}</span>
                  </>
                )}
              </p>
              <p className="text-sm font-semibold">Total {formatPrice(order.total)}</p>

              {totalCost != null && orderProfit != null && (
                <p>
                  <span className="text-muted-foreground">Cost</span> {formatPrice(totalCost)}
                  <span className="mx-1.5 text-muted-foreground">·</span>
                  <span className="text-muted-foreground">Packing</span> {formatPrice(packingCharge)}
                  <span className="mx-1.5 text-muted-foreground">·</span>
                  <span className="text-muted-foreground">Profit</span>{" "}
                  <span className={`font-semibold ${orderProfit >= 0 ? "text-success" : "text-destructive"}`}>
                    {formatPrice(orderProfit)}
                  </span>
                </p>
              )}

              {order.payment_status === "refund_pending" && (
                <p className="text-[11px] text-foreground/80 bg-muted/30 border border-primary/30 rounded-lg p-2 mt-1">
                  Contact <span className="font-medium">{order.contact_phone}</span> to issue a manual refund via JazzCash / Easypaisa / Bank.
                </p>
              )}

              {order.stock_deducted_at && (
                <p className="text-[11px] text-muted-foreground pt-1">Stock deducted {new Date(order.stock_deducted_at).toLocaleString()}</p>
              )}
            </div>
          </section>

          {/* Notes */}
          <div onClick={(e) => e.stopPropagation()}>
            <AdminOrderNotes order={order} onUpdate={onUpdate} />
          </div>

          {/* Items */}
          <section className="rounded-xl border border-border overflow-hidden">
            <div className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/30">
              Items ({items.reduce((n: number, i: AdminOrderItem) => n + (i.quantity || 0), 0)})
            </div>
            <div className="divide-y divide-border">
              {items.map((item: AdminOrderItem) => {
                const variantImages = item.product_variants?.variant_images
                  ?.slice()
                  ?.sort((a, b) => ((a.sort_order ?? 0) - (b.sort_order ?? 0)))
                  ?.map((vi) => vi.image_url);
                const imgUrl = (variantImages && variantImages[0]) || item.products?.product_images?.[0]?.image_url;
                const discountAmount = item.discount_amount ?? 0;
                const cartItem: CartItem = {
                  id: String(item.id),
                  cartItemId: `order-${item.id}`,
                  product: {
                    id: item.product_id ?? 0,
                    name: item.product_name ?? "Unknown product",
                    slug: item.products?.slug ?? "",
                    product_description: null,
                    highlights: null,
                    price: item.unit_price,
                    cost: null,
                    weight: null,
                    weight_unit: "kg",
                    length: null,
                    width: null,
                    height: null,
                    dimension_unit: "cm",
                    daraz_id: null,
                    category_id: null,
                    hidden: false,
                    inStock: true,
                    stockQuantity: 0,
                    sku: "",
                    physicalSalesCount: 0,
                    salesCount: 0,
                    tags: [],
                    customizations: [],
                    variants: [],
                    images: imgUrl ? [imgUrl] : [],
                  },
                  variantId: null,
                  quantity: item.quantity,
                  customizations: (item.product_options ?? {}) as SelectedCustomizations,
                  specialNote: "",
                };
                return (
                  <ProductRow
                    key={item.id}
                    item={cartItem}
                    salePrice={discountAmount > 0 ? (item.total_price - discountAmount) / item.quantity : undefined}
                    variant="compact"
                    linkProps={{
                      target: "_blank",
                      rel: "noopener noreferrer",
                      onClick: (e) => e.stopPropagation(),
                    }}
                    quantity={item.quantity}
                  />
                );
              })}
            </div>
          </section>

          {/* Danger zone */}
          <div className="flex justify-end">
            <DeleteOrderButton orderId={order.id} onDeleted={onDelete} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Delete order ─────────────────────────────────────────────────────────
// Permanently removes the order from the database (items, returns, etc.
// cascade). Requires an explicit confirm. Stock is restored server-side if
// it was deducted at checkout.

function DeleteOrderButton({ orderId, onDeleted }: { orderId: number; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const run = async () => {
    setPending(true);
    try {
      const res = await deleteOrder(orderId);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Order deleted.");
        onDeleted();
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={pending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-destructive/20 text-destructive bg-destructive/10 hover:bg-destructive/20 transition-colors disabled:opacity-50"
      >
        <Trash2 className="w-3.5 h-3.5" />
        Delete Order
      </button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this order permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              Removes the order and its items from the database. This can&apos;t be undone. Stock is restored if it was deducted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep Order</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={pending}
              onClick={run}
            >
              {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}