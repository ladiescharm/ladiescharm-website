"use client";

import { useState, useMemo, useEffect } from "react";
import { AdminOrderCourierControls, AdminReturnControls, AdminPaymentControls, AdminOrderNotes } from "./OrderActionControls";
import { syncPostExOrdersStatus, getAllOrdersAdmin, trackOrderWithPostex } from "../actions";
import { getPostExTrackingUrl, POSTEX_MAX_AWB_TRACKING_NUMBERS } from "@/lib/postex";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ShoppingBag,
  Search,
  Package,
  Truck,
  User,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Copy,
  ExternalLink,
  RefreshCw,
  Printer,
  X,
  Sparkles,
  Plus,
  Download,
} from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import Link from "next/link";
import { formatPrice, toTitleCase } from "@/lib/utils";
import { calculateShippingCost, DEFAULT_SHIPPING_CONFIG } from "@/lib/shipping";
import { CreateCustomOrderModal } from "./CreateCustomOrderModal";
import { DarazSalesImportTab } from "./DarazSalesImportTab";

interface OrdersAdminClientProps {
  initialOrders: any[];
}

const tabs = [
  { id: "all", label: "All Orders" },
  { id: "confirmed", label: "Confirmed" },
  { id: "processing", label: "Processing" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
  { id: "returns", label: "Returns / Refunds" },
  { id: "cancelled", label: "Cancelled" },
];

function matchesTab(order: any, tabId: string) {
  if (tabId === "all") return true;
  if (tabId === "confirmed") return order.status === "confirmed";
  if (tabId === "processing") return order.status === "processing";
  if (tabId === "shipped") return order.status === "shipped";
  if (tabId === "delivered") return order.status === "delivered";
  if (tabId === "returns") return ["return_requested", "returned"].includes(order.status) || order.payment_status === "refund_pending";
  if (tabId === "cancelled") return ["cancelled_by_admin", "cancelled_by_customer"].includes(order.status);
  return true;
}

export function OrdersAdminClient({ initialOrders }: OrdersAdminClientProps) {
  const [orders, setOrders] = useState<any[]>(initialOrders);
  const [isSyncingPostEx, setIsSyncingPostEx] = useState(false);
  const [activeTab, setActiveTab] = useState("confirmed");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedOrders, setExpandedOrders] = useState<Set<number>>(new Set());
  const [selectedForAwb, setSelectedForAwb] = useState<Set<number>>(new Set());
  const [isPrintingAwb, setIsPrintingAwb] = useState(false);
  const [isCreateCustomOpen, setIsCreateCustomOpen] = useState(false);

  const handleRefreshOrders = async () => {
    try {
      const freshOrders = await getAllOrdersAdmin();
      setOrders(freshOrders);
    } catch (e) {
      console.error("Failed to refresh admin orders:", e);
    }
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
    } catch (err) {
      if (showToast) toast.error("Failed to sync PostEx order status.");
    } finally {
      setIsSyncingPostEx(false);
    }
  };

  // Automatically sync PostEx statuses on component mount
  useEffect(() => {
    handleSyncPostEx(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const toggleAwbSelection = (orderId: number) => {
    setSelectedForAwb((prev) => {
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
    const toastId = toast.loading(
      cleaned.length > 1 ? `Generating ${cleaned.length} airway bills...` : "Generating airway bill..."
    );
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
      setSelectedForAwb(new Set());
    } catch (err) {
      toast.error("Failed to generate airway bill.", { id: toastId });
    } finally {
      setIsPrintingAwb(false);
    }
  };

  const handleOrderUpdate = (orderId: number, fields: Record<string, any>) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...fields } : o))
    );
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesTab(order, activeTab)) return false;
      if (!q) return true;

      const matchNum = order.order_number?.toLowerCase().includes(q);
      const matchName = order.shipping_name?.toLowerCase().includes(q);
      const matchPhone = order.contact_phone?.toLowerCase().includes(q);
      const matchEmail = order.contact_email?.toLowerCase().includes(q);
      const matchCity = order.shipping_city?.toLowerCase().includes(q);
      const matchTracking = order.tracking_number?.toLowerCase().includes(q);
      const matchItems = order.order_items?.some((i: any) =>
        i.product_name?.toLowerCase().includes(q)
      );

      return matchNum || matchName || matchPhone || matchEmail || matchCity || matchTracking || matchItems;
    });
  }, [orders, activeTab, searchQuery]);

  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-7xl mx-auto space-y-8">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-5 pb-6 border-b border-border sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Order Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage customer orders, track PostEx shipments, and handle manual refunds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Create Custom Order Button */}
          <button
            onClick={() => setIsCreateCustomOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground px-3.5 py-2 text-xs font-medium transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Custom Order</span>
          </button>

          {/* Sync PostEx Button */}
          <button
            onClick={() => handleSyncPostEx(true)}
            disabled={isSyncingPostEx}
            className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
            title="Sync latest delivery statuses from PostEx API"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary ${isSyncingPostEx ? "animate-spin" : ""}`} />
            <span>{isSyncingPostEx ? "Syncing PostEx..." : "Sync PostEx"}</span>
          </button>
        </div>
      </div>

      <CreateCustomOrderModal
        isOpen={isCreateCustomOpen}
        onClose={() => setIsCreateCustomOpen(false)}
        onOrderCreated={handleRefreshOrders}
      />

      {/* ── Controls: Tabs & Search ──────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          <button
            onClick={() => setActiveTab("sales")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              activeTab === "sales"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Import Sales
          </button>
        </div>

        {activeTab !== "sales" && (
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
        )}
      </div>

      {/* ── Bulk Airway Bill Bar ─────────────────────────────────────────── */}
      {activeTab !== "sales" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-blush/20 px-4 py-2.5">
          <p className="text-xs font-medium text-foreground">
            {selectedForAwb.size > 0 ? (
              <>
                {selectedForAwb.size} order{selectedForAwb.size > 1 ? "s" : ""} selected
                {selectedForAwb.size > POSTEX_MAX_AWB_TRACKING_NUMBERS && (
                  <span className="text-destructive"> · max {POSTEX_MAX_AWB_TRACKING_NUMBERS} per print</span>
                )}
              </>
            ) : (
              <span className="text-muted-foreground">Select orders to print airway bills</span>
            )}
          </p>
          <div className="flex items-center gap-2">
            {selectedForAwb.size > 0 && (
              <button
                onClick={() => setSelectedForAwb(new Set())}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            <button
              onClick={() => {
                const numbers = orders
                  .filter((o) => selectedForAwb.has(o.id))
                  .map((o) => o.tracking_number);
                handlePrintAirwayBills(numbers);
              }}
              disabled={isPrintingAwb || selectedForAwb.size === 0 || selectedForAwb.size > POSTEX_MAX_AWB_TRACKING_NUMBERS}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-foreground bg-primary rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Airway Bill{selectedForAwb.size > 1 ? "s" : ""}
            </button>
          </div>
        </div>
      )}

      {/* ── Orders List ──────────────────────────────────────────────────── */}
      {activeTab === "sales" ? (
        <DarazSalesImportTab />
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-14 text-center">
          <ShoppingBag className="w-8 h-8 text-muted-foreground/50 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground">No orders found</p>
          <p className="text-xs text-muted-foreground mt-1">Try adjusting your filters or search terms.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isExpanded = expandedOrders.has(order.id);
            const items = order.order_items || [];
            const trackingUrl = order.tracking_number ? getPostExTrackingUrl(order.tracking_number) : null;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-border bg-card overflow-hidden transition-colors hover:border-foreground/15"
              >
                {/* ── Order Header Row ─────────────────────────────────── */}
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Checkbox
                      checked={selectedForAwb.has(order.id)}
                      onCheckedChange={() => toggleAwbSelection(order.id)}
                      disabled={!order.tracking_number}
                      title={
                        order.tracking_number
                          ? "Select for airway bill printing"
                          : "Book with PostEx first to print an airway bill"
                      }
                      className="shrink-0"
                    />
                    <div className="w-10 h-10 rounded-full bg-blush/60 flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5 text-primary" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-foreground">#{order.order_number}</span>
                        <span className="text-xs text-muted-foreground">
                          · {new Date(order.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        <span className="text-foreground font-medium">{order.shipping_name}</span> · {order.contact_phone}
                      </p>
                    </div>
                  </div>

                  {/* Actions & Status badges (read-only — status only ever changes via a
                      guarded action button, never a free-form dropdown) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
                      <span className="text-[11px] text-muted-foreground font-medium">Payment</span>
                      <span className="text-xs font-medium">{toTitleCase(order.payment_status.replace(/_/g, " "))}</span>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
                      <span className="text-[11px] text-muted-foreground font-medium">Order</span>
                      <span className="text-xs font-medium">{toTitleCase(order.status.replace(/_/g, " "))}</span>
                    </div>

                    <AdminPaymentControls order={order} onUpdate={(fields) => handleOrderUpdate(order.id, fields)} />

                    <p className="text-sm font-semibold text-foreground tabular-nums px-2">
                      {formatPrice(order.total)}
                    </p>

                    <button
                      onClick={() => toggleExpand(order.id)}
                      className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* ── PostEx Quick Courier Bar ─────────────────────────── */}
                <div className="px-5 py-2.5 bg-champagne/25 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-primary" />
                      <span className="font-medium text-foreground">PostEx Courier:</span>
                    </div>

                    {order.tracking_number ? (
                      <div className="flex items-center gap-2">
                        <a
                          href={trackingUrl || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono font-semibold text-primary hover:underline flex items-center gap-1 bg-card px-2 py-0.5 rounded-md border border-border"
                        >
                          {order.tracking_number}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          title="Fetch live courier status from PostEx"
                          onClick={async () => {
                            try {
                              const res = await trackOrderWithPostex(order.tracking_number!);
                              if (!res.success) throw new Error(res.error ?? "Tracking failed");
                              const latest = res.statusHistory?.[res.statusHistory.length - 1];
                              toast.success(
                                latest
                                  ? `${order.order_number}: ${latest.transactionStatusMessage}`
                                  : `${order.order_number}: ${res.orderStatus ?? "No status data"}`
                              );
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Tracking failed");
                            }
                          }}
                          className="text-[10px] font-semibold text-muted-foreground hover:text-foreground border border-border rounded-full px-2 py-0.5 transition-colors"
                        >
                          Track
                        </button>
                        {order.postex_status && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-card text-muted-foreground border border-border">
                            {order.postex_status}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground italic">Not booked yet</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {order.tracking_number && (
                      <button
                        onClick={() => handlePrintAirwayBills([order.tracking_number])}
                        disabled={isPrintingAwb}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-foreground bg-card border border-border rounded-md hover:bg-muted transition-colors disabled:opacity-50"
                        title="Print PostEx Airway Bill"
                      >
                        <Printer className="w-3.5 h-3.5 text-primary" />
                        <span>Print AWB</span>
                      </button>
                    )}
                    <AdminOrderCourierControls order={order} onUpdate={(fields) => handleOrderUpdate(order.id, fields)} />
                  </div>
                </div>

                {/* ── Return request (only rendered once a return exists) ── */}
                {order.returns && order.returns.length > 0 && (
                  <div className="px-5 py-2.5 border-t border-border">
                    <AdminReturnControls order={order} onUpdate={(fields) => handleOrderUpdate(order.id, fields)} />
                  </div>
                )}

                {/* ── Expanded Order Details ────────────────────────────── */}
                {isExpanded && (
                  <div className="p-5 space-y-5 border-t border-border">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {/* Customer */}
                      <div className="rounded-xl border border-border p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-primary" />
                            Customer
                          </p>
                          <button
                            onClick={() =>
                              copyToClipboard(
                                `${order.shipping_name}\nPhone: ${order.contact_phone}\nEmail: ${order.contact_email || "N/A"}\nAddress: ${order.shipping_address}, ${order.shipping_city}, ${order.shipping_state}`,
                                "Customer Details"
                              )
                            }
                            className="text-[10px] font-medium text-primary hover:text-accent-foreground flex items-center gap-1 transition-colors"
                          >
                            <Copy className="w-3 h-3" />
                            Copy
                          </button>
                        </div>

                        <div className="text-xs space-y-1 text-foreground">
                          <p><span className="text-muted-foreground">Name:</span> {order.shipping_name}</p>
                          <p><span className="text-muted-foreground">Phone:</span> {order.contact_phone}</p>
                          <p><span className="text-muted-foreground">Email:</span> {order.contact_email || "N/A"}</p>
                          {order.notes && (
                            <p className="mt-2 text-[11px] bg-muted/50 p-2 rounded-lg border border-border text-foreground">
                              <span className="font-medium">Order Notes:</span> {order.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Shipping & Weight */}
                      <div className="rounded-xl border border-border p-4 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-primary" />
                          Shipping & Weight
                        </p>

                        <div className="text-xs space-y-1 text-foreground">
                          <p><span className="text-muted-foreground">Address:</span> {order.shipping_address}</p>
                          <p><span className="text-muted-foreground">City / State:</span> {order.shipping_city}, {order.shipping_state || "PK"}</p>
                          {(() => {
                            const items = order.order_items || [];
                            let totalWeight = 0;
                            items.forEach((i: any) => {
                              const w = i.product_variants?.weight ?? i.products?.weight;
                              const u = i.product_variants?.weight_unit ?? i.products?.weight_unit ?? "kg";
                              totalWeight += (u === "g" ? (w ?? 0) / 1000 : (w ?? 0)) * (i.quantity || 1);
                            });
                            if (totalWeight <= 0) return (
                              <p><span className="text-muted-foreground">Weight:</span> N/A</p>
                            );
                            const recalcSubtotal = (() => {
                              let s = 0;
                              items.forEach((i: any) => {
                                const price = i.product_variants?.special_price ?? i.product_variants?.price ?? i.products?.special_price ?? i.products?.price;
                                if (price != null) s += price * (i.quantity || 1);
                              });
                              return s;
                            })();
                            const breakdown = calculateShippingCost({
                              cartSubtotal: recalcSubtotal || Number(order.subtotal) || 0,
                              weightKg: totalWeight,
                              destCity: order.shipping_city,
                              destProvince: order.shipping_state,
                              config: DEFAULT_SHIPPING_CONFIG,
                            });
                            const imaginary = Math.ceil(breakdown.subtotalBeforeTax + breakdown.salesTax);
                            return (
                              <div className="space-y-1">
                                <p>
                                  <span className="text-muted-foreground">Weight:</span>{" "}
                                  {totalWeight < 1 ? `${Math.round(totalWeight * 1000)}g` : `${totalWeight.toFixed(2)}kg`} · {toTitleCase(breakdown.zone.replace(/_/g, " "))}
                                </p>
                                <p className="font-medium text-foreground">
                                  <span className="text-muted-foreground font-normal">Shipping (calc):</span> {formatPrice(imaginary)}
                                </p>
                                <div className="text-[11px] text-muted-foreground leading-relaxed">
                                  Base: {formatPrice(Math.ceil(breakdown.baseRate))} · Fuel: {formatPrice(Math.ceil(breakdown.fuelSurcharge))} · Tax: {formatPrice(Math.ceil(breakdown.salesTax))}
                                </div>
                              </div>
                            );
                          })()}
                          <p><span className="text-muted-foreground">Shipping Cost:</span> {formatPrice(order.shipping_cost)}</p>
                        </div>
                      </div>

                      {/* Payment & Refund */}
                      <div className="rounded-xl border border-border p-4 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <DollarSign className="w-3.5 h-3.5 text-primary" />
                          Payment & Refund
                        </p>

                        <div className="text-xs space-y-1 text-foreground">
                          <p>
                            <span className="text-muted-foreground">Method:</span>{" "}
                            {order.payment_method === "cod" ? "Cash on Delivery (COD)" : "Online Payment (RapidPay)"}
                          </p>
                          <p>
                            <span className="text-muted-foreground">Payment Status:</span>{" "}
                            <span className="font-medium uppercase tracking-wide text-[11px] px-1.5 py-0.5 rounded-md bg-muted/50 border border-border">
                              {order.payment_status}
                            </span>
                          </p>
                          <div className="pt-1 space-y-1">
                            <p><span className="text-muted-foreground">Subtotal:</span> {formatPrice(order.subtotal)}</p>
                            {(() => {
                              const items = order.order_items || [];
                              let recalcSubtotal = 0;
                              items.forEach((i: any) => {
                                const price = i.product_variants?.special_price ?? i.product_variants?.price ?? i.products?.special_price ?? i.products?.price;
                                if (price != null) recalcSubtotal += price * (i.quantity || 1);
                              });
                              let totalWeight = 0;
                              items.forEach((i: any) => {
                                const w = i.product_variants?.weight ?? i.products?.weight;
                                const u = i.product_variants?.weight_unit ?? i.products?.weight_unit ?? "kg";
                                totalWeight += (u === "g" ? (w ?? 0) / 1000 : (w ?? 0)) * (i.quantity || 1);
                              });
                              if (totalWeight <= 0) return (
                                <p className="text-xs"><span className="text-muted-foreground">Calc Total:</span> {formatPrice(Math.ceil(recalcSubtotal || Number(order.subtotal) || 0))}</p>
                              );
                              const breakdown = calculateShippingCost({
                                cartSubtotal: recalcSubtotal || Number(order.subtotal) || 0,
                                weightKg: totalWeight,
                                destCity: order.shipping_city,
                                destProvince: order.shipping_state,
                                config: DEFAULT_SHIPPING_CONFIG,
                              });
                              const imaginary = Math.ceil(breakdown.subtotalBeforeTax + breakdown.salesTax);
                              const calcTotal = Math.ceil(recalcSubtotal || Number(order.subtotal) || 0) + imaginary;
                              const discountGiven = Math.max(0, calcTotal - Number(order.total));
                              return (
                                <div className="space-y-1">
                                  <p className="text-xs"><span className="text-muted-foreground">Recalc Subtotal:</span> {formatPrice(Math.ceil(recalcSubtotal || Number(order.subtotal) || 0))}</p>
                                  <p className="text-xs"><span className="text-muted-foreground">Calc Total:</span> {formatPrice(calcTotal)} <span className="text-muted-foreground">(items + shipping)</span></p>
                                  {discountGiven > 0 && (
                                    <p className="text-emerald-600">
                                      <span className="text-muted-foreground">Discount Given:</span> −{formatPrice(discountGiven)}
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                            {Number(order.discount_amount) > 0 && (
                              <p className="text-emerald-600">
                                <span className="text-muted-foreground">Discount:</span> −{formatPrice(order.discount_amount)}
                              </p>
                            )}
                            <p className="text-sm font-semibold text-foreground">
                              Total: {formatPrice(order.total)}
                            </p>
                          </div>

                          {order.payment_status === "refund_pending" && (
                            <div className="mt-3 p-2.5 rounded-lg border border-primary/30 bg-blush/30 space-y-1">
                              <p className="text-xs font-semibold text-accent-foreground">Refund Required</p>
                              <p className="text-[11px] text-foreground/80">
                                Contact customer at <span className="font-medium">{order.contact_phone}</span> to issue a manual refund via JazzCash / Easypaisa / Bank.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Courier & PostEx Status */}
                      <div className="rounded-xl border border-border p-4 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-primary" />
                          Courier Details
                        </p>

                        <div className="text-xs space-y-2 text-foreground">
                          <p>
                            <span className="text-muted-foreground">Tracking #:</span>{" "}
                            {order.tracking_number ? (
                              <span className="font-mono font-semibold text-foreground ml-1">{order.tracking_number}</span>
                            ) : (
                              <span className="text-muted-foreground italic ml-1">Not Booked Yet</span>
                            )}
                          </p>
                          <p>
                            <span className="text-muted-foreground">PostEx Status:</span>{" "}
                            <span className="font-medium text-foreground ml-1">{order.postex_status || "UnBooked"}</span>
                          </p>

                          {order.tracking_number && (
                            <div className="pt-1">
                              <a
                                href={trackingUrl || "#"}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              >
                                Track on PostEx Portal
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Admin-only private notes — a scratchpad the admin writes/reads
                        themselves, kept separate from order.notes above (which the
                        customer supplied at checkout). */}
                    <AdminOrderNotes order={order} onUpdate={(fields) => handleOrderUpdate(order.id, fields)} />

                    {/* Order Items */}
                    <div className="rounded-xl border border-border overflow-hidden">
                      <div className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/30">
                        Items Purchased ({items.reduce((n: number, i: any) => n + (i.quantity || 0), 0)})
                      </div>
                      <div className="divide-y divide-border">
                        {items.map((item: any) => {
                          const variantImages = item.product_variants?.variant_images
                            ?.slice()
                            ?.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
                            ?.map((vi: any) => vi.image_url);
                          const imgUrl = (variantImages && variantImages[0]) || item.products?.product_images?.[0]?.image_url;
                          return (
                            <div key={item.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                              <div className="flex items-center gap-3 min-w-0">
                                {imgUrl ? (
                                  <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-border shrink-0">
                                    <ProductImage src={imgUrl} alt={item.product_name} fill className="object-cover" />
                                  </div>
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
                                    <Package className="w-4 h-4 text-muted-foreground" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  {item.products?.slug ? (
                                    <Link
                                      href={`/product/${item.products.slug}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-foreground hover:text-primary hover:underline truncate block"
                                    >
                                      {item.product_name}
                                    </Link>
                                  ) : (
                                    <p className="font-medium text-foreground truncate">{item.product_name}</p>
                                  )}
                                  {item.product_options && (
                                    <p className="text-[11px] text-muted-foreground">
                                      {Object.entries(item.product_options).map(([k, v]) => `${k}: ${v}`).join(", ")}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <p className="font-medium text-foreground">
                                  {formatPrice(item.unit_price)} × {item.quantity}
                                </p>
                                <p className="text-muted-foreground font-mono">
                                  {formatPrice(item.total_price)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
