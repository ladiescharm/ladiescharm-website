"use client";

import { useState, useEffect, useTransition } from "react";
import { toast } from "sonner";
import { updatePaymentStatus } from "@/app/admin/actions";

const statuses = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refund_pending", label: "Refund Pending" },
  { value: "refunded", label: "Refunded" },
];

export function PaymentStatusSelect({
  orderId,
  currentStatus,
  onStatusChange,
}: {
  orderId: number;
  currentStatus: string;
  onStatusChange?: (newStatus: string) => void;
}) {
  const [status, setStatus] = useState(currentStatus || "pending");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setStatus(currentStatus || "pending");
  }, [currentStatus]);

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    if (newStatus === status) return;

    const previousStatus = status;
    setStatus(newStatus);
    if (onStatusChange) {
      onStatusChange(newStatus);
    }

    startTransition(async () => {
      const res = await updatePaymentStatus(orderId, newStatus);
      if (res.error) {
        toast.error(res.error);
        setStatus(previousStatus);
        if (onStatusChange) {
          onStatusChange(previousStatus);
        }
      } else {
        toast.success(`Payment status updated to ${newStatus}`);
      }
    });
  };

  return (
    <div className="relative">
      <select
        value={status}
        onChange={handleStatusChange}
        disabled={isPending}
        className={`text-xs font-medium px-2 py-1 rounded-md border border-border/50 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-rose-petal/20 transition-all ${
          isPending ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        {statuses.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}
