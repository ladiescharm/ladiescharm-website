"use client";

/**
 * Unified admin order/courier/return/payment action controls — replaces the
 * old free-form OrderStatusSelect + PaymentStatusSelect + PostExBookingButton
 * with buttons gated by the shared guards in lib/order-state-machine.ts.
 * Each button only renders when its guard would actually succeed (see
 * getAdmin*Buttons in that file), so what's on screen always matches what's
 * allowed right now per docs/order_status_flow.md.
 */

import { useState } from "react";
import { toast } from "sonner";
import { Truck, Loader2, RotateCcw, XCircle, Ban, RefreshCcw, Undo2 } from "lucide-react";
import {
  bookOrderWithPostEx,
  cancelPostexBooking,
  rebookPostex,
  adminCancelOrder,
  adminRejectReturn,
  adminProcessRefund,
} from "../actions";
import {
  getAdminOrderCourierButtons,
  getAdminReturnButtons,
  getAdminPaymentButtons,
  type OrderRecord,
  type ReturnRecord,
} from "@/lib/order-state-machine";

type AdminOrder = OrderRecord & {
  id: number;
  tracking_number: string | null;
  returns?: (ReturnRecord & { id: number })[] | null;
};

function ActionButton({
  onClick,
  loading,
  label,
  loadingLabel,
  icon: Icon,
  className,
}: {
  onClick: () => void;
  loading: boolean;
  label: string;
  loadingLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  className: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${className}`}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
      <span>{loading ? loadingLabel : label}</span>
    </button>
  );
}

// ── Order & Courier Management (admin/actions matrix §A) ────────────────────

export function AdminOrderCourierControls({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, any>) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const buttons = getAdminOrderCourierButtons(order);

  const run = async (name: string, fn: () => Promise<any>, onOk: (res: any) => void) => {
    setPending(name);
    try {
      const res = await fn();
      if (res.error) {
        toast.error(res.error);
      } else {
        onOk(res);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {buttons.bookPostex.visible && (
        <ActionButton
          icon={Truck}
          label="Book PostEx"
          loadingLabel="Booking..."
          loading={pending === "book"}
          className="text-rose-800 bg-rose-50 border-rose-200 hover:bg-rose-100"
          onClick={() =>
            run(
              "book",
              () => bookOrderWithPostEx(order.id, "Normal"),
              (res) => {
                onUpdate({ tracking_number: res.trackingNumber, postex_status: "Unbooked", status: "processing" });
                toast.success(`Booked with PostEx: ${res.trackingNumber}`);
              }
            )
          }
        />
      )}

      {buttons.cancelPostex.visible && (
        <ActionButton
          icon={XCircle}
          label="Cancel PostEx"
          loadingLabel="Cancelling..."
          loading={pending === "cancelPostex"}
          className="text-red-700 bg-red-50 border-red-200 hover:bg-red-100"
          onClick={() =>
            run(
              "cancelPostex",
              () => cancelPostexBooking(order.id),
              () => {
                onUpdate({ postex_status: "Un-Assigned By Me" });
                toast.success("PostEx booking unassigned.");
              }
            )
          }
        />
      )}

      {buttons.rebookPostex.visible && (
        <ActionButton
          icon={RotateCcw}
          label="Rebook PostEx"
          loadingLabel="Rebooking..."
          loading={pending === "rebook"}
          className="text-orange-800 bg-orange-50 border-orange-200 hover:bg-orange-100"
          onClick={() =>
            run(
              "rebook",
              () => rebookPostex(order.id),
              (res) => {
                onUpdate({ tracking_number: res.trackingNumber, postex_status: "Unbooked" });
                toast.success(`Rebooked with PostEx: ${res.trackingNumber}`);
              }
            )
          }
        />
      )}

      {buttons.cancelOrder.visible && (
        <ActionButton
          icon={Ban}
          label="Cancel Order"
          loadingLabel="Cancelling..."
          loading={pending === "cancelOrder"}
          className="text-destructive bg-destructive/10 border-destructive/20 hover:bg-destructive/20"
          onClick={() => {
            if (!confirm("Cancel this order? Stock will be restored and a refund queued if it was paid.")) return;
            run(
              "cancelOrder",
              () => adminCancelOrder(order.id),
              () => {
                onUpdate({
                  status: "cancelled",
                  ...(order.payment_status === "paid" ? { payment_status: "refund_pending" } : {}),
                });
                toast.success("Order cancelled.");
              }
            );
          }}
        />
      )}
    </div>
  );
}

// ── Return Request Management (admin/actions matrix §B) ─────────────────────

export function AdminReturnControls({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, any>) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);

  // Most recent non-rejected return record, if any — the one currently "in play".
  const ret = (order.returns ?? [])
    .slice()
    .sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : -1))[0] as (ReturnRecord & { id: number }) | undefined;

  if (!ret) return null;

  const buttons = getAdminReturnButtons(order, ret);
  if (!buttons.bookPostexReturn.visible && !buttons.rejectReturn.visible) return null;

  const run = async (name: string, fn: () => Promise<any>, onOk: (res: any) => void) => {
    setPending(name);
    try {
      const res = await fn();
      if (res.error) {
        toast.error(res.error);
      } else {
        onOk(res);
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-orange-700 bg-orange-50 border border-orange-200 rounded-full px-2 py-0.5">
        Return: {ret.status}
      </span>

      {buttons.bookPostexReturn.visible && (
        <ActionButton
          icon={Undo2}
          label="Book Return (Reverse)"
          loadingLabel="Booking..."
          loading={pending === "bookReturn"}
          className="text-orange-800 bg-orange-50 border-orange-200 hover:bg-orange-100"
          onClick={() =>
            run(
              "bookReturn",
              () => bookOrderWithPostEx(order.id, "Reversed"),
              (res) => {
                onUpdate({
                  tracking_number: res.trackingNumber,
                  postex_status: "Unbooked",
                  ...(order.payment_status === "paid" ? { payment_status: "refund_pending" } : {}),
                });
                toast.success(`Booked return pickup: ${res.trackingNumber}`);
              }
            )
          }
        />
      )}

      {buttons.rejectReturn.visible && (
        <ActionButton
          icon={XCircle}
          label="Reject Return"
          loadingLabel="Rejecting..."
          loading={pending === "rejectReturn"}
          className="text-red-700 bg-red-50 border-red-200 hover:bg-red-100"
          onClick={() =>
            run(
              "rejectReturn",
              () => adminRejectReturn(ret.id),
              () => {
                onUpdate({});
                toast.success("Return request rejected.");
              }
            )
          }
        />
      )}
    </div>
  );
}

// ── Payment / Refund (admin/actions matrix §C) ──────────────────────────────

export function AdminPaymentControls({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, any>) => void;
}) {
  const [pending, setPending] = useState(false);
  const buttons = getAdminPaymentButtons(order);
  if (!buttons.processRefund.visible) return null;

  const handleClick = async () => {
    if (!confirm("Confirm you've already sent the manual refund (Bank/JazzCash/Easypaisa)?")) return;
    setPending(true);
    try {
      const res = await adminProcessRefund(order.id);
      if (res.error) {
        toast.error(res.error);
      } else {
        onUpdate({ payment_status: "refunded" });
        toast.success("Marked as refunded.");
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <ActionButton
      icon={RefreshCcw}
      label="Process Refund"
      loadingLabel="Processing..."
      loading={pending}
      className="text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
      onClick={handleClick}
    />
  );
}
