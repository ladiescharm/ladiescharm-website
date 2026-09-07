"use client";

import { useTransition, useState } from "react";
import { toast } from "sonner";
import { initiateReturn } from "./actions";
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

export function ReturnOrderButton({ orderId }: { orderId: number }) {
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please provide a reason for the return.");
      return;
    }

    startTransition(async () => {
      const res = await initiateReturn(orderId, reason);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Return request submitted.");
        setIsOpen(false);
      }
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <button className="text-xs font-medium text-warning hover:text-warning transition-colors underline underline-offset-2">
          Initiate Return
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Initiate Return</DialogTitle>
          <DialogDescription className="sr-only">
            Provide a reason to initiate a return for this order.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <label htmlFor="reason" className="text-sm font-medium text-foreground">
              Reason for Return <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="resize-none"
              rows={4}
              placeholder="Tell us why you are returning this order..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Submitting..." : "Submit Return"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
