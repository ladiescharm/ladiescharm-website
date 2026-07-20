"use client";

import { useTransition } from "react";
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
}: {
  orderId: number;
  currentStatus: string;
}) {
  const [isPending, startTransition] = useTransition();

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    
    startTransition(async () => {
      const res = await updatePaymentStatus(orderId, newStatus);
      if (res.error) {
        toast.error(res.error);
        // Reset the select value on error
        e.target.value = currentStatus;
      } else {
        toast.success(`Payment status updated to ${newStatus}`);
      }
    });
  };

  return (
    <div className="relative">
      <select
        defaultValue={currentStatus || "pending"}
        onChange={handleStatusChange}
        disabled={isPending}
        className="appearance-none bg-background border border-border text-sm rounded-md px-3 py-1.5 pr-8 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 cursor-pointer text-foreground"
      >
        {statuses.map((status) => (
          <option key={status.value} value={status.value}>
            {status.label}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-muted-foreground">
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
}
