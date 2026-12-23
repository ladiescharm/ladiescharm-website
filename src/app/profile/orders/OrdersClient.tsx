"use client";

import { useMemo, useState } from "react";
import { ProductRow } from "@/components/ui/ProductRow";
import { CancelOrderButton } from "./CancelOrderButton";
import { ReturnOrderButton } from "./ReturnOrderButton";
import { WriteReviewButton } from "./WriteReviewButton";
import { ReorderButton } from "./ReorderButton";
import { getPostExTrackingUrl } from "@/lib/postex";
import { getCustomerOrderButtons, getWriteReviewButton } from "@/lib/order-state-machine";
import type { OrderStatus, PaymentMethod, PaymentStatus, ReturnStatus, ReviewStatus } from "@/lib/order-state-machine";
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
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";
import type { CartItem, SelectedCustomizations } from "@/lib/types";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "@/components/ui/empty";

/* ── Status config ──────────────────────────────────────────── */

export type CustomerOrderItem = {
  id: number;
  product_id: number;
  product_name: string;
  product_options: Record<string, string> | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  products: { slug: string | null; product_images: { image_url: string }[] } | null;
};

export type CustomerOrderRow = {
  id: number;
  order_number: string;
  total: number;
  subtotal: number | null;
  shipping_cost: number | null;
  discount_amount: number | null;
  discount_code: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  shipping_name: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  tracking_number: string | null;
  postex_status: string | null;
  created_at: string;
  order_items: CustomerOrderItem[];
  returns: { id: number; status: ReturnStatus }[];
};

const statusConfig: Record<string, { label: string; className: string; icon: LucideIcon }> = {
  confirmed: { label: "Confirmed", className: "text-info bg-info-soft border border-info-border", icon: CheckCircle2 },
  processing: { label: "Processing", className: "text-violet bg-violet-soft border border-violet-border", icon: Package },
  shipped: { label: "Shipped", className: "text-indigo bg-indigo-soft border border-indigo-border", icon: Truck },
  delivered: { label: "Delivered", className: "text-success bg-success-soft border border-success-border", icon: MapPin },
  return_requested: { label: "Return Requested", className: "text-warning bg-warning-soft border border-warning-border", icon: RefreshCcw },
  returned: { label: "Returned", className: "text-muted-foreground bg-muted border border-border", icon: RefreshCcw },
  cancelled_by_admin: { label: "Cancelled by Store", className: "text-destructive bg-destructive/10 border border-destructive/20", icon: XCircle },
  cancelled_by_customer: { label: "Cancelled by You", className: "text-destructive bg-destructive/10 border border-destructive/20", icon: XCircle },
};

const timelineSteps = [
  { key: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { key: "processing", label: "Processing", icon: Package },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: MapPin },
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
  { id: "all", label: "All" },
  { id: "to-ship", label: "To Ship" },
  { id: "to-receive", label: "To Receive" },
  { id: "to-review", label: "To Review" },
  { id: "returns", label: "Returns" },
];

function matchesTab(order: CustomerOrderRow, tabId: string) {
  if (tabId === "all") return true;
  if (tabId === "to-ship") return ["confirmed", "processing"].includes(order.status);
  if (tabId === "to-receive") return order.status === "shipped";
  if (tabId === "to-review") return order.status === "delivered";
  if (tabId === "returns") return ["cancelled_by_admin", "cancelled_by_customer", "return_requested", "returned"].includes(order.status);
  return true;
}

/* ── Component ──────────────────────────────────────────────── */

export function OrdersClient({ allOrders, reviewsByProductId = {} }: { allOrders: CustomerOrderRow[]; reviewsByProductId?: Record<number, string> }) {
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
      const inItems = order.order_items?.some((i: CustomerOrderItem) =>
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
          <TabsList variant="line" className="w-full justify-start gap-1 overflow-x-auto overflow-y-hidden scrollbar-none p-0 sm:w-auto">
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
        <Empty>
          <EmptyMedia variant="icon">
            <ShoppingBag className="size-4" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>
              {allOrders.length === 0 ? "No orders yet" : "No orders match"}
            </EmptyTitle>
            <EmptyDescription>
              {allOrders.length === 0
                ? "When you place an order, it will appear here."
                : "Try a different search term or filter."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {allOrders.length === 0 ? (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary/80"
              >
                Start Shopping <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : hasActiveFilters ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setActiveTab("all"); setSearch(""); }}
              >
                Clear filters
              </Button>
            ) : null}
          </EmptyContent>
        </Empty>
      ) : (
        /* ── Order list ────────────────────────────────────── */
        <div className="space-y-4">
          {filteredOrders.map((order: CustomerOrderRow) => {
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
                          className="text-xs font-mono font-bold text-primary hover:underline"
                        >
                          {order.tracking_number}
                        </a>
                        {/* {order.postex_status && (
                          <span className="text-[10px] text-muted-foreground font-medium">
                            Status: {getPostexCustomerStatusLabel(order.postex_status)}
                          </span>
                        )} */}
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
                  {(order.discount_amount ?? 0) > 0 && (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Discount{order.discount_code ? ` (${order.discount_code})` : ""}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-primary">-{formatPrice(order.discount_amount as number)}</p>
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
                          className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${isExpanded ? "rotate-180" : ""
                            }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="mt-3 space-y-3">
                          {items.map((item: CustomerOrderItem) => {
                            const imageUrl = item.products?.product_images?.[0]?.image_url;
                            const cartItem: CartItem = {
                              id: String(item.id),
                              cartItemId: `order-${item.id}`,
                              product: {
                                id: item.product_id,
                                name: item.product_name,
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
                                images: imageUrl ? [imageUrl] : [],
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
                                variant="compact"
                                quantity={item.quantity}
                              >
                                {(() => {
                                  const existingStatus = reviewsByProductId[item.product_id];
                                  const writeReviewButton = getWriteReviewButton(
                                    order,
                                    existingStatus ? { status: existingStatus as ReviewStatus } : null
                                  );
                                  if (writeReviewButton.visible) {
                                    return (
                                      <div>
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
                              </ProductRow>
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
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning-soft">
                        <RefreshCcw className="h-3.5 w-3.5 text-warning" />
                      </div>
                      <p className="text-xs font-medium text-warning">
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
                      <div className="absolute left-0 top-5 h-0.5 w-full rounded-full bg-border/50" />
                      <div
                        className="absolute left-0 top-5 h-0.5 rounded-full bg-success transition-all duration-500"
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
                                className={`z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${isCompleted
                                    ? "border-success bg-success text-success-foreground"
                                    : "border-border bg-card text-muted-foreground/50"
                                  } ${isCurrent ? "ring-4 ring-success/20" : ""}`}
                              >
                                <StepIcon className="h-3 w-3" />
                              </div>
                              <p className={`whitespace-nowrap text-[10px] font-medium ${isCompleted ? "text-foreground" : "text-muted-foreground/50"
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
