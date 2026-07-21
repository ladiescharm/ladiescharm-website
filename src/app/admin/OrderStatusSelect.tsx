"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { updateOrderStatus } from "@/app/admin/actions";

const statuses = [
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "return_requested", label: "Return Requested" },
  { value: "returned", label: "Returned" },
  { value: "cancelled", label: "Cancelled" },
];

export function OrderStatusSelect({
  orderId,
  currentStatus,
}: {
  orderId: number;
  currentStatus: string;
}) {
  const [isPending, startTransition] = useTransition();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    if (newStatus === currentStatus) return;

    startTransition(async () => {
      const res = await updateOrderStatus(orderId, newStatus);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(`Order status updated to ${newStatus}`);
      }
    });
  };

  return (
    <select
      disabled={isPending}
      value={currentStatus}
      onChange={handleChange}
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
  );
}
