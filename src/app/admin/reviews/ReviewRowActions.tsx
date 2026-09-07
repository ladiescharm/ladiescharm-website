"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X, Trash2, Loader2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { updateReviewStatus, deleteReview } from "./actions";

export function ReviewRowActions({ reviewId, status }: { reviewId: number; status: string }) {
  const router = useRouter();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const handleStatusChange = async (next: "approved" | "rejected") => {
    setIsPending(true);
    try {
      const result = await updateReviewStatus(reviewId, next);
      if (result.error) throw new Error(result.error);
      toast.success(next === "approved" ? "Review approved" : "Review rejected");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update review";
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  };

  const handleDelete = async () => {
    setIsPending(true);
    try {
      const result = await deleteReview(reviewId);
      if (result.error) throw new Error(result.error);
      toast.success("Review deleted");
      setIsDeleteOpen(false);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete review";
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2 shrink-0">
        {status === "pending" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => handleStatusChange("approved")}
          >
            <Check className="mr-1.5 h-3.5 w-3.5" />
            Approve
          </Button>
        )}
        {status === "pending" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => handleStatusChange("rejected")}
          >
            <X className="mr-1.5 h-3.5 w-3.5" />
            Reject
          </Button>
        )}
        <button
          type="button"
          onClick={() => setIsDeleteOpen(true)}
          disabled={isPending}
          className="text-muted-foreground hover:text-destructive transition-colors"
          aria-label="Delete review"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the review and its images. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
