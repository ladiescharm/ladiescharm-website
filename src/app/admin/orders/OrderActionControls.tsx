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
import { Truck, Loader2, RotateCcw, XCircle, Ban, RefreshCcw, Undo2, StickyNote, Mail, RefreshCw, CheckCircle2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  bookOrderWithPostEx,
  cancelPostexBooking,
  rebookPostex,
  adminCancelOrder,
  adminUpdateOrderStatus,
  adminUpdatePaymentStatus,
  adminRejectReturn,
  adminProcessRefund,
  updateOrderAdminNotes,
  resendOrderDeliveredEmail,
  syncOrderStockToDaraz,
} from "../actions";
import {
  ADMIN_MANUAL_ORDER_STATUSES,
  ADMIN_MANUAL_PAYMENT_STATUSES,
  getAdminOrderCourierButtons,
  getAdminReturnButtons,
  getAdminPaymentButtons,
  type OrderRecord,
  type OrderStatus,
  type PaymentStatus,
  type ReturnRecord,
} from "@/lib/order-state-machine";

type AdminOrderReturn = ReturnRecord & { id: number; created_at: string };

type AdminOrder = OrderRecord & {
  id: number;
  tracking_number: string | null;
  admin_notes?: string | null;
  contact_email?: string | null;
  stock_deducted_at?: string | null;
  returns?: AdminOrderReturn[] | null;
};

/** Shape of the success/error objects returned by the admin server actions
 * this component calls — the union the actions actually return has disjoint
 * success/error branches, so a permissive optional-field record keeps the
 * `run` callbacks type-safe without `any`. */
type ActionResult = {
  error?: string;
  trackingNumber?: string;
  orderPatch?: object;
  patch?: object;
  returnPatch?: object;
  stockDeductedAt?: string | null;
  synced?: number;
  skipped?: { reason: string }[];
  failed?: { reason: string }[];
};

interface ActionButtonProps {
  onClick: () => void;
  loading: boolean;
  label: string;
  loadingLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  className: string;
  disabled?: boolean;
}

function ActionButton({ onClick, loading, label, loadingLabel, icon: Icon, className, disabled }: ActionButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${className}`}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
      <span>{loading ? loadingLabel : label}</span>
    </button>
  );
}

// ── Order & Courier Management (admin/actions matrix §A) ────────────────────

export function AdminOrderStatusSelect({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [pending, setPending] = useState(false);

  const handleChange = async (value: string) => {
    const nextStatus = value as OrderStatus;
    if (nextStatus === order.status) return;
    setPending(true);
    try {
      const res = await adminUpdateOrderStatus(order.id, nextStatus);
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      if ("patch" in res && res.patch) {
        onUpdate(res.patch as Record<string, unknown>);
      }
      const label =
        ADMIN_MANUAL_ORDER_STATUSES.find((s) => s.value === nextStatus)?.label ?? nextStatus;
      toast.success(`Order status updated to ${label}.`);
    } catch {
      toast.error("Failed to update order status.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Select value={order.status} onValueChange={handleChange} disabled={pending}>
        <SelectTrigger size="sm" className="w-52 bg-card text-xs">
          <SelectValue placeholder="Change status" />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {ADMIN_MANUAL_ORDER_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value} className="text-xs">
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
    </div>
  );
}

export function AdminPaymentStatusSelect({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [pending, setPending] = useState(false);

  const handleChange = async (value: string) => {
    const nextStatus = value as PaymentStatus;
    if (nextStatus === order.payment_status) return;
    setPending(true);
    try {
      const res = await adminUpdatePaymentStatus(order.id, nextStatus);
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      if ("patch" in res && res.patch) {
        onUpdate(res.patch as Record<string, unknown>);
      }
      const label =
        ADMIN_MANUAL_PAYMENT_STATUSES.find((s) => s.value === nextStatus)?.label ?? nextStatus;
      toast.success(`Payment status updated to ${label}.`);
    } catch {
      toast.error("Failed to update payment status.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Select value={order.payment_status} onValueChange={handleChange} disabled={pending}>
        <SelectTrigger size="sm" className="w-44 bg-card text-xs">
          <SelectValue placeholder="Payment status" />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {ADMIN_MANUAL_PAYMENT_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value} className="text-xs">
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
    </div>
  );
}

export function AdminOrderCourierControls({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const buttons = getAdminOrderCourierButtons(order);
  const stockSynced = Boolean(order.stock_deducted_at);

  const run = async (name: string, fn: () => Promise<ActionResult>, onOk: (res: ActionResult) => void) => {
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
          className="text-primary bg-primary/10 border-primary/20 hover:bg-primary/15"
          onClick={() =>
            run(
              "book",
              () => bookOrderWithPostEx(order.id, "Normal"),
              (res) => {
                onUpdate(res.orderPatch as Record<string, unknown>);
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
          className="text-danger bg-danger-soft border-danger-border hover:bg-danger-soft"
          onClick={() =>
            run(
              "cancelPostex",
              () => cancelPostexBooking(order.id),
              (res) => {
                onUpdate(res.patch as Record<string, unknown>);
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
          className="text-warning bg-warning-soft border-warning-border hover:bg-warning-soft"
          onClick={() =>
            run(
              "rebook",
              () => rebookPostex(order.id),
              (res) => {
                onUpdate(res.patch as Record<string, unknown>);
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
          onClick={() => setConfirmCancel(true)}
        />
      )}

      {order.status === "delivered" && (
        <ActionButton
          icon={Mail}
          label="Resend Delivered Email"
          loadingLabel="Sending..."
          loading={pending === "resendDeliveredEmail"}
          className="text-info bg-info-soft border-info-border hover:bg-info-soft"
          onClick={() =>
            run(
              "resendDeliveredEmail",
              () => resendOrderDeliveredEmail(order.id),
              () => toast.success("Delivered email sent.")
            )
          }
        />
      )}

      <ActionButton
        icon={stockSynced ? CheckCircle2 : RefreshCw}
        label={stockSynced ? "Synced To Daraz" : "Sync Stock To Daraz"}
        loadingLabel="Syncing..."
        loading={pending === "syncDaraz"}
        disabled={stockSynced}
        className="text-indigo bg-indigo-soft border-indigo-border hover:bg-indigo-soft"
        onClick={() =>
          run(
            "syncDaraz",
            () => syncOrderStockToDaraz(order.id),
            (res) => {
              if (res.stockDeductedAt) onUpdate({ stock_deducted_at: res.stockDeductedAt });
              const synced = res.synced ?? 0;
              const problems = [...(res.skipped ?? []), ...(res.failed ?? [])];
              if (synced > 0) toast.success(`Synced ${synced} order${synced > 1 ? "s" : ""} to Daraz.`);
              if (problems.length > 0) {
                toast.error(problems.map((p) => p.reason).join(" · "));
              }
            }
          )
        }
      />

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
            <AlertDialogDescription>
              Stock will be restored and a refund queued if it was paid.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending === "cancelOrder"}>Keep Order</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={pending === "cancelOrder"}
              onClick={() =>
                run(
                  "cancelOrder",
                  () => adminCancelOrder(order.id),
                  (res) => {
                    onUpdate(res.patch as Record<string, unknown>);
                    toast.success("Order cancelled.");
                  }
                )
              }
            >
              {pending === "cancelOrder" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Cancel Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ── Return Request Management (admin/actions matrix §B) ─────────────────────

export function AdminReturnControls({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);

  // Most recent non-rejected return record, if any — the one currently "in play".
  const ret = (order.returns ?? [])
    .slice()
    .sort((a: AdminOrderReturn, b: AdminOrderReturn) => (a.created_at < b.created_at ? 1 : -1))[0];

  if (!ret) return null;

  const buttons = getAdminReturnButtons(order, ret);
  if (!buttons.bookPostexReturn.visible && !buttons.rejectReturn.visible) return null;

  const run = async (name: string, fn: () => Promise<ActionResult>, onOk: (res: ActionResult) => void) => {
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
      <span className="text-[11px] font-semibold uppercase tracking-wider text-warning bg-warning-soft border border-warning-border rounded-full px-2 py-0.5">
        Return: {ret.status}
      </span>

      {buttons.bookPostexReturn.visible && (
        <ActionButton
          icon={Undo2}
          label="Book Return (Reverse)"
          loadingLabel="Booking..."
          loading={pending === "bookReturn"}
          className="text-warning bg-warning-soft border-warning-border hover:bg-warning-soft"
          onClick={() =>
            run(
              "bookReturn",
              () => bookOrderWithPostEx(order.id, "Reversed"),
              (res) => {
                onUpdate({
                  ...(res.orderPatch as Record<string, unknown>),
                  returns: (order.returns ?? []).map((r: AdminOrderReturn) => (r.id === ret.id ? { ...r, status: "approved" } : r)),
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
          className="text-danger bg-danger-soft border-danger-border hover:bg-danger-soft"
          onClick={() =>
            run(
              "rejectReturn",
              () => adminRejectReturn(ret.id),
              (res) => {
                onUpdate({
                  ...(res.orderPatch as Record<string, unknown>),
                  returns: (order.returns ?? []).map((r: AdminOrderReturn) => (r.id === ret.id ? { ...r, ...res.returnPatch } : r)),
                });
                toast.success("Return request rejected — order reverted to delivered.");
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
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [pending, setPending] = useState(false);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const buttons = getAdminPaymentButtons(order);
  if (!buttons.processRefund.visible) return null;

  const handleClick = async () => {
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
    <>
      <ActionButton
        icon={RefreshCcw}
        label="Process Refund"
        loadingLabel="Processing..."
        loading={pending}
        className="text-success bg-success-soft border-success-border hover:bg-success-soft"
        onClick={() => setConfirmRefund(true)}
      />

      <AlertDialog open={confirmRefund} onOpenChange={setConfirmRefund}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark order as refunded?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm you&apos;ve already sent the manual refund (Bank/JazzCash/Easypaisa).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={pending}
              onClick={handleClick}
            >
              {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ── Admin-only Notes ──────────────────────────────────────────────────────
// A private scratchpad admin can write to themselves, per order — separate
// from `order.notes` (the customer's own delivery instructions from
// checkout, shown read-only elsewhere in this row). Never fetched or
// rendered anywhere customer-facing.

export function AdminOrderNotes({
  order,
  onUpdate,
}: {
  order: AdminOrder;
  onUpdate: (fields: Record<string, unknown>) => void;
}) {
  const [value, setValue] = useState(order.admin_notes ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = value !== (order.admin_notes ?? "");

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await updateOrderAdminNotes(order.id, value);
      if (res.error) {
        toast.error(res.error);
      } else {
        onUpdate({ admin_notes: res.admin_notes });
        toast.success("Notes saved.");
      }
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-border p-4 space-y-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <StickyNote className="w-3.5 h-3.5 text-primary" />
        Admin Notes
      </p>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Notes for yourself or other admins about this order..."
        rows={2}
        className="w-full text-xs rounded-lg border border-border bg-card p-2 resize-none focus:outline-none focus:ring-1 focus:ring-primary"
      />
      {dirty && (
        <ActionButton
          icon={StickyNote}
          label="Save Notes"
          loadingLabel="Saving..."
          loading={saving}
          className="text-primary bg-primary/5 border-primary/20 hover:bg-primary/10"
          onClick={handleSave}
        />
      )}
    </div>
  );
}
