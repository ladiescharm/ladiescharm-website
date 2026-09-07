"use client";

import { useTransition, useState } from "react";
import { toast } from "sonner";
import { cancelOrder } from "./actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function CancelOrderButton({ orderId }: { orderId: number }) {
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please provide a reason for the cancellation.");
      return;
    }

    startTransition(async () => {
      const res = await cancelOrder(orderId, reason);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Order cancelled successfully.");
        setIsOpen(false);
      }
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <button className="text-xs font-medium text-destructive hover:text-destructive/80 transition-colors underline underline-offset-2">
          Cancel Order
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Order</DialogTitle>
          <DialogDescription className="sr-only">
            Confirm you want to cancel this order. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to cancel this order? This action cannot be undone.
          </p>
          <div className="space-y-2">
            <label htmlFor="reason" className="text-sm font-medium text-foreground">
              Reason for cancellation <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="reason"
              required
              placeholder="Please tell us why you are cancelling..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="resize-none"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isPending}>
              Keep Order
            </Button>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "Cancelling..." : "Cancel Order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
