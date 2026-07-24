"use client";

import { useMemo, useState } from "react";
import { CancelOrderButton } from "./CancelOrderButton";
import { ReturnOrderButton } from "./ReturnOrderButton";
import { WriteReviewButton } from "./WriteReviewButton";
import { ReorderButton } from "./ReorderButton";
import { getPostExTrackingUrl } from "@/lib/postex";
import { getCustomerOrderButtons, getWriteReviewButton, getPostexCustomerStatusLabel } from "@/lib/order-state-machine";
import {
  ShoppingBag,
  Package,
  Truck,
  MapPin,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  Search,
  X,
  ChevronDown,
} from "lucide-react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/* ── Status config ──────────────────────────────────────────── */

const statusConfig: Record<string, { label: string; className: string; icon: any }> = {
  confirmed:             { label: "Confirmed",             className: "text-blue-700 bg-blue-50 border border-blue-200",               icon: CheckCircle2 },
  processing:            { label: "Processing",            className: "text-purple-700 bg-purple-50 border border-purple-200",             icon: Package },
  shipped:               { label: "Shipped",               className: "text-indigo-700 bg-indigo-50 border border-indigo-200",             icon: Truck },
  delivered:             { label: "Delivered",             className: "text-green-700 bg-green-50 border border-green-200",            icon: MapPin },
  return_requested:      { label: "Return Requested",      className: "text-orange-700 bg-orange-50 border border-orange-200",         icon: RefreshCcw },
  returned:              { label: "Returned",              className: "text-muted-foreground bg-muted border border-border",           icon: RefreshCcw },
  cancelled_by_admin:    { label: "Cancelled by Store",    className: "text-destructive bg-destructive/10 border border-destructive/20",icon: XCircle },
  cancelled_by_customer: { label: "Cancelled by You",      className: "text-destructive bg-destructive/10 border border-destructive/20",icon: XCircle },
};

const timelineSteps = [
  { key: "confirmed",  label: "Confirmed",  icon: CheckCircle2 },
  { key: "processing", label: "Processing", icon: Package },
  { key: "shipped",    label: "Shipped",    icon: Truck },
  { key: "delivered",  label: "Delivered",  icon: MapPin },
];

function getStepIndex(status: string): number {
  if (status === "cancelled_by_admin" || status === "cancelled_by_customer") return -1;
  const idx = timelineSteps.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

const paymentMethodLabels: Record<string, string> = {
  rapidpay: "Online Payment",
  cod: "Cash on Delivery",
};

/* ── Tab definitions ────────────────────────────────────────── */

const tabs = [
  { id: "all",        label: "All" },
  { id: "to-ship",    label: "To Ship" },
  { id: "to-receive", label: "To Receive" },
  { id: "to-review",  label: "To Review" },
  { id: "returns",    label: "Returns" },
];

function matchesTab(order: any, tabId: string) {
  if (tabId === "all") return true;
  if (tabId === "to-ship") return ["confirmed", "processing"].includes(order.status);
  if (tabId === "to-receive") return order.status === "shipped";
  if (tabId === "to-review") return order.status === "delivered";
  if (tabId === "returns") return ["cancelled_by_admin", "cancelled_by_customer", "return_requested", "returned"].includes(order.status);
  return true;
}

/* ── Component ──────────────────────────────────────────────── */

export function OrdersClient({ allOrders, reviewsByProductId = {} }: { allOrders: any[]; reviewsByProductId?: Record<number, string> }) {
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  // Delivered orders start expanded so the "Write a Review" button (which
  // lives inside the items list) is visible immediately, instead of being
  // hidden behind an extra click to expand.
  const [expandedIds, setExpandedIds] = useState<Set<number>>(
    () => new Set(allOrders.filter((o) => o.status === "delivered").map((o) => o.id))
  );

  const query = search.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return allOrders.filter((order) => {
      if (!matchesTab(order, activeTab)) return false;
      if (!query) return true;
      const inNumber = order.order_number?.toLowerCase().includes(query);
      const inItems = order.order_items?.some((i: any) =>
        i.product_name?.toLowerCase().includes(query)
      );
      return inNumber || inItems;
    });
  }, [allOrders, activeTab, query]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const hasActiveFilters = activeTab !== "all" || query.length > 0;

  return (
    <div className="space-y-6">
      {/* ── Controls ─────────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList variant="line" className="w-full justify-start gap-1 overflow-x-auto p-0 sm:w-auto">
            {tabs.map((tab) => {
              const count = allOrders.filter((o) => matchesTab(o, tab.id)).length;
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="flex-none gap-1.5 data-active:after:bg-primary"
                >
                  {tab.label}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {count}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or product"
            className="pl-8 pr-7"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ── Empty state ──────────────────────────────────────── */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <ShoppingBag className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium text-foreground">
            {allOrders.length === 0 ? "No orders yet" : "No orders match"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {allOrders.length === 0
              ? "When you place an order, it will appear here."
              : "Try a different search term or filter."}
          </p>
          {allOrders.length === 0 ? (
            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary/80"
            >
              Start Shopping →
            </Link>
          ) : hasActiveFilters ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => { setActiveTab("all"); setSearch(""); }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : (
        /* ── Order list ────────────────────────────────────── */
        <div className="space-y-4">
          {filteredOrders.map((order: any) => {
            const s = statusConfig[order.status] ?? {
              label: order.status,
              className: "text-muted-foreground bg-muted border border-border",
              icon: Package,
            };
            const StatusIcon = s.icon;
            const currentStep = getStepIndex(order.status);
            const items = order.order_items ?? [];
            const isExpanded = expandedIds.has(order.id);
            const existingReturn = (order.returns ?? [])[0] ?? null;
            const orderButtons = getCustomerOrderButtons(order, { existingReturn });

            return (
              <div
                key={order.id}
                className="rounded-xl border border-border bg-card transition-colors hover:border-foreground/15"
              >
                {/* ── Header row ───────────────────────────── */}
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Package className="h-4.5 w-4.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-semibold tracking-wide text-foreground">
                        #{order.order_number}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(order.created_at).toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                        {items.length > 0 && ` · ${items.length} ${items.length === 1 ? "item" : "items"}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.className}`}>
                      <StatusIcon className="h-3.5 w-3.5" />
                      {s.label}
                    </span>
                    <div className="flex items-center gap-3">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatPrice(order.total)}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {orderButtons.cancelOrder.visible && <CancelOrderButton orderId={order.id} />}
                        {orderButtons.initiateReturn.visible && <ReturnOrderButton orderId={order.id} />}
                        {orderButtons.reorderItems.visible && <ReorderButton orderId={order.id} />}
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* ── Details grid ─────────────────────────── */}
                <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Payment</p>
                    <p className="mt-0.5 text-xs font-medium text-foreground">
                      {paymentMethodLabels[order.payment_method] ?? order.payment_method}
                    </p>
                  </div>

                  {order.tracking_number ? (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">PostEx Courier</p>
                      <div className="flex flex-col items-start gap-0.5 mt-0.5">
                        <a
                          href={getPostExTrackingUrl(order.tracking_number)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-mono font-bold text-rose-600 hover:underline"
                        >
                          {order.tracking_number}
                        </a>
                        {order.postex_status && (
                          <span className="text-[10px] text-muted-foreground font-medium">
                            Status: {getPostexCustomerStatusLabel(order.postex_status)}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : order.shipping_name ? (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Ship To</p>
                      <p className="mt-0.5 truncate text-xs font-medium text-foreground">{order.shipping_name}</p>
                    </div>
                  ) : null}
                  {order.shipping_city && (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">City</p>
                      <p className="mt-0.5 text-xs font-medium text-foreground">{order.shipping_city}</p>
                    </div>
                  )}
                  {order.subtotal != null && (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Subtotal</p>
                      <p className="mt-0.5 text-xs font-medium text-foreground">{formatPrice(order.subtotal)}</p>
                    </div>
                  )}
                </div>

                {/* ── Items (collapsible) ──────────────────── */}
                {items.length > 0 && (
                  <>
                    <Separator />
                    <div className="p-4 sm:p-5">
                      <button
                        onClick={() => toggleExpand(order.id)}
                        className="flex w-full items-center justify-between text-left"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
                          Items ({items.length})
                        </p>
                        <ChevronDown
                          className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="mt-3 space-y-3">
                          {items.map((item: any) => {
                            const options = item.product_options
                              ? Object.entries(item.product_options).map(([k, v]) => `${k}: ${v}`).join(", ")
                              : "";
                            const imageUrl = item.products?.product_images?.[0]?.image_url;
                            const slug = item.products?.slug;

                            return (
                              <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                                <div className="flex min-w-0 flex-1 items-start gap-3">
                                  {imageUrl ? (
                                    <div className="w-14 h-14 rounded-md border border-border bg-muted overflow-hidden shrink-0">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={imageUrl} alt={item.product_name} className="w-full h-full object-cover" />
                                    </div>
                                  ) : (
                                    <div className="w-14 h-14 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                                      <Package className="w-6 h-6 text-muted-foreground/50" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    {slug ? (
                                      <Link href={`/product/${slug}`} className="block break-words text-xs font-medium text-foreground hover:underline">
                                        {item.product_name}
                                      </Link>
                                    ) : (
                                      <p className="break-words text-xs font-medium text-foreground">{item.product_name}</p>
                                    )}
                                    {options && (
                                      <p className="mt-0.5 text-[11px] text-muted-foreground">{options}</p>
                                    )}
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">Qty: {item.quantity}</p>
                                    {(() => {
                                      const existingStatus = reviewsByProductId[item.product_id];
                                      const writeReviewButton = getWriteReviewButton(
                                        order,
                                        existingStatus ? { status: existingStatus as any } : null
                                      );
                                      if (writeReviewButton.visible) {
                                        return (
                                          <div className="mt-1.5">
                                            <WriteReviewButton
                                              productId={item.product_id}
                                              orderItemId={item.id}
                                              productName={item.product_name}
                                            />
                                          </div>
                                        );
                                      }
                                      if (existingStatus) {
                                        return (
                                          <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
                                            Review {existingStatus === "pending" ? "submitted (awaiting approval)" : existingStatus}
                                          </p>
                                        );
                                      }
                                      return null;
                                    })()}
                                  </div>
                                </div>
                                <p className="shrink-0 text-xs font-medium tabular-nums text-foreground">
                                  {formatPrice(item.total_price)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ── Timeline ─────────────────────────────── */}
                <Separator />
                <div className="p-4 sm:p-5">
                  {["cancelled_by_admin", "cancelled_by_customer"].includes(order.status) ? (
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-destructive/10">
                        <XCircle className="h-3.5 w-3.5 text-destructive" />
                      </div>
                      <p className="text-xs font-medium text-destructive">
                        {order.status === "cancelled_by_customer" ? "You cancelled this order" : "Order was cancelled by store"}
                      </p>
                    </div>
                  ) : ["returned", "return_requested"].includes(order.status) ? (
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100">
                        <RefreshCcw className="h-3.5 w-3.5 text-orange-600" />
                      </div>
                      <p className="text-xs font-medium text-orange-600">
                        {order.status === "return_requested"
                          ? existingReturn?.status === "approved"
                            ? "Return Approved — Pickup Scheduled"
                            : existingReturn?.status === "rejected"
                            ? "Return Request Declined"
                            : existingReturn?.status === "completed"
                            ? "Return Completed"
                            : "Return Requested (Under Review)"
                          : "Order has been returned"}
                      </p>
                    </div>
                  ) : (
                    <div className="relative pt-2">
                      <div className="absolute left-0 top-5 h-[2px] w-full rounded-full bg-border/50" />
                      <div
                        className="absolute left-0 top-5 h-[2px] rounded-full bg-green-500 transition-all duration-500"
                        style={{
                          width: `${currentStep === 0 ? 0 : (currentStep / (timelineSteps.length - 1)) * 100}%`,
                        }}
                      />
                      <div className="relative flex justify-between">
                        {timelineSteps.map((step, idx) => {
                          const isCompleted = idx <= currentStep;
                          const isCurrent = idx === currentStep;
                          const StepIcon = step.icon;
                          return (
                            <div key={step.key} className="flex flex-col items-center gap-2">
                              <div
                                className={`z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                                  isCompleted
                                    ? "border-green-500 bg-green-500 text-white"
                                    : "border-border bg-white text-muted-foreground/50"
                                } ${isCurrent ? "ring-4 ring-green-500/20" : ""}`}
                              >
                                <StepIcon className="h-3 w-3" />
                              </div>
                              <p className={`whitespace-nowrap text-[10px] font-medium ${
                                isCompleted ? "text-foreground" : "text-muted-foreground/50"
                              }`}>
                                {step.label}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
