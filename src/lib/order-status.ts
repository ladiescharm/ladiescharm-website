import { Clock, CheckCircle2, Truck, MapPin, RefreshCcw, XCircle, Package, type LucideIcon } from "lucide-react";

export type StatusMeta = { label: string; className: string; icon: LucideIcon };

// Shared across /profile (overview + orders) so every screen describes
// an order status the same way.
export const statusConfig: Record<string, StatusMeta> = {
  pending: { label: "Pending", className: "bg-amber-50 text-amber-700", icon: Clock },
  confirmed: { label: "Confirmed", className: "bg-blue-50 text-blue-700", icon: CheckCircle2 },
  processing: { label: "Processing", className: "bg-blue-50 text-blue-700", icon: CheckCircle2 },
  shipped: { label: "Shipped", className: "bg-indigo-50 text-indigo-700", icon: Truck },
  delivered: { label: "Delivered", className: "bg-green-50 text-green-700", icon: MapPin },
  return_requested: { label: "Return Requested", className: "bg-orange-50 text-orange-700", icon: RefreshCcw },
  returned: { label: "Returned", className: "bg-gray-100 text-gray-700", icon: RefreshCcw },
  cancelled: { label: "Cancelled", className: "bg-red-50 text-red-700", icon: XCircle },
};

export function getStatusMeta(status: string): StatusMeta {
  return statusConfig[status] ?? { label: status, className: "bg-muted text-muted-foreground", icon: Package };
}

export const paymentMethodLabels: Record<string, string> = {
  rapidpay: "Online Payment",
  cod: "Cash on Delivery",
  bank_transfer: "Bank Transfer",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};

export const timelineSteps: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "pending", label: "Placed", icon: Clock },
  { key: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: MapPin },
];

export function getTimelineStepIndex(status: string): number {
  if (status === "cancelled") return -1;
  const idx = timelineSteps.findIndex((s) => s.key === status);
  if (idx !== -1) return idx;
  if (status === "processing") return 0;
  return 0;
}
