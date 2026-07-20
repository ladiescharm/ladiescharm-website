"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { reorderOrderItems } from "./actions";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";

export function ReorderButton({ orderId }: { orderId: number }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleReorder = () => {
    startTransition(async () => {
      const res = await reorderOrderItems(orderId);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Items added to your cart!");
        window.location.href = "/cart"; // Force full reload to update CartProvider state
      }
    });
  };

  return (
    <button
      onClick={handleReorder}
      disabled={isPending}
      className="text-xs font-medium text-charcoal border border-border bg-white hover:bg-gray-50 px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-50"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${isPending ? 'animate-spin' : ''}`} />
      {isPending ? "Reordering..." : "Reorder Items"}
    </button>
  );
}
