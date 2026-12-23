"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Package,
  Truck,
  MapPin,
  Search,
  ExternalLink,
  Loader2,
  XCircle,
  RefreshCcw,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ProductRow } from "@/components/ui/ProductRow";
import { formatPrice, toTitleCase } from "@/lib/utils";
import type { CartItem, SelectedCustomizations } from "@/lib/types";
import { trackGuestOrder, type TrackedOrderResult } from "./actions";

const TIMELINE_STEPS = [
  { key: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { key: "processing", label: "Processing", icon: Package },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: MapPin },
] as const;

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  confirmed: {
    label: "Confirmed",
    className: "text-info bg-info-soft border border-info-border",
  },
  processing: {
    label: "Processing",
    className: "text-violet bg-violet-soft border border-violet-border",
  },
  shipped: {
    label: "Shipped",
    className: "text-indigo bg-indigo-soft border border-indigo-border",
  },
  delivered: {
    label: "Delivered",
    className: "text-success bg-success-soft border border-success-border",
  },
  return_requested: {
    label: "Return Requested",
    className: "text-warning bg-warning-soft border border-warning-border",
  },
  returned: {
    label: "Returned",
    className: "text-muted-foreground bg-muted border border-border",
  },
  cancelled_by_admin: {
    label: "Cancelled by Store",
    className: "text-destructive bg-destructive/10 border border-destructive/20",
  },
  cancelled_by_customer: {
    label: "Cancelled",
    className: "text-destructive bg-destructive/10 border border-destructive/20",
  },
};

export function TrackOrderClient() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get("order") ?? "";
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<TrackedOrderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await trackGuestOrder(orderNumber, phone);
      if (res.error || !res.order) {
        setResult(null);
        setError(res.error ?? "Order not found.");
        return;
      }
      setResult(res.order);
    });
  };

  const stepIndex = result
    ? TIMELINE_STEPS.findIndex((s) => s.key === result.status)
    : -1;
  const isNormalTimeline =
    result != null &&
    ["confirmed", "processing", "shipped", "delivered"].includes(result.status);
  const badge = result
    ? (STATUS_BADGE[result.status] ?? {
        label: toTitleCase(result.status.replace(/_/g, " ")),
        className: "text-foreground bg-muted border border-border",
      })
    : null;

  return (
    <div className="space-y-8">
      {/* Lookup card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border/60 bg-card p-6 sm:p-8 shadow-2xs space-y-5"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="track-order-number">Order Number</Label>
            <Input
              id="track-order-number"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. LC-123456-7890"
              autoComplete="off"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="track-phone">Phone Number</Label>
            <Input
              id="track-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 03001234567"
              autoComplete="tel"
              required
            />
          </div>
        </div>

        {error && (
          <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        <Button
          type="submit"
          disabled={isPending}
          className="w-full sm:w-auto bg-primary hover:bg-primary-strong text-primary-foreground px-6"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Checking Order...
            </>
          ) : (
            <>
              <Search className="w-4 h-4 mr-2" />
              Track Order
            </>
          )}
        </Button>
      </form>

      {/* Order status result */}
      {result && badge && (
        <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">
          <div className="p-6 sm:p-8 space-y-6">
            {/* Header row */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  Order #{result.order_number}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Placed on{" "}
                  {new Date(result.created_at).toLocaleDateString("en-PK", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}{" "}
                  · Destination: <span className="text-foreground font-medium">{result.shipping_city}</span>
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${badge.className}`}
              >
                {result.status.startsWith("cancelled") ? (
                  <XCircle className="w-3.5 h-3.5" />
                ) : result.status.startsWith("return") ? (
                  <RefreshCcw className="w-3.5 h-3.5" />
                ) : null}
                {badge.label}
              </span>
            </div>

            {/* 4-step timeline for active pipeline orders */}
            {isNormalTimeline && (
              <div className="grid grid-cols-4 gap-2 pt-2">
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = idx <= stepIndex;
                  const StepIcon = step.icon;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center gap-2">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                          done
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary/60 text-muted-foreground border-border"
                        }`}
                      >
                        <StepIcon className="w-4 h-4" />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs font-medium ${
                          done ? "text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Courier details when booked */}
            {(result.tracking_number || result.courierStatusLabel) && (
              <div className="rounded-xl border border-border bg-secondary/40 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-primary" />
                    PostEx Courier Update
                  </p>
                  {result.courierStatusLabel && (
                    <p className="text-muted-foreground">
                      Status:{" "}
                      <span className="text-foreground font-medium">
                        {result.courierStatusLabel}
                      </span>
                    </p>
                  )}
                  {result.tracking_number && (
                    <p className="text-muted-foreground">
                      Tracking #:{" "}
                      <span className="font-mono text-foreground font-medium">
                        {result.tracking_number}
                      </span>
                    </p>
                  )}
                </div>
                {result.trackingUrl && (
                  <a
                    href={result.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    Track on PostEx
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <Separator />

            {/* Items */}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Items ({result.items.reduce((s, i) => s + i.quantity, 0)})
              </p>
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {result.items.map((item) => {
                  const cartItem: CartItem = {
                    id: String(item.id),
                    cartItemId: `track-${item.id}`,
                    product: {
                      id: item.product_id ?? 0,
                      name: item.product_name,
                      slug: item.slug ?? "",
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
                      images: item.image ? [item.image] : [],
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
                      salePrice={
                        item.discount_amount > 0
                          ? (item.total_price - item.discount_amount) / item.quantity
                          : undefined
                      }
                      variant="compact"
                      quantity={item.quantity}
                    />
                  );
                })}
              </div>
            </div>

            <Separator />

            {/* Payment & totals */}
            <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
              <div className="text-xs text-muted-foreground space-y-0.5">
                <p>
                  Payment:{" "}
                  <span className="text-foreground font-medium">
                    {result.payment_method === "cod" ? "Cash on Delivery" : "Online Payment"}
                  </span>{" "}
                  ({toTitleCase(result.payment_status.replace(/_/g, " "))})
                </p>
                <p>
                  Subtotal {formatPrice(result.subtotal)} · Shipping{" "}
                  {formatPrice(result.shipping_cost)}
                  {result.discount_amount > 0 && ` · Discount −${formatPrice(result.discount_amount)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Order Total</p>
                <p className="text-lg font-bold text-primary tabular-nums">
                  {formatPrice(result.total)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-secondary/40 border-t border-border px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Have an account? Manage orders from your profile.</span>
            <Link href="/profile/orders" className="font-medium text-primary hover:underline">
              My Orders
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
