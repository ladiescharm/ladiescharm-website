"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Edit, Loader2, ScanQrCode, Trash2 } from "lucide-react";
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
import { deleteProduct } from "./actions";

export function ProductRowActions({ productId, productName }: { productId: number; productName: string }) {
  const router = useRouter();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteProduct(productId);
      if (result.error) throw new Error(result.error);
      toast.success("Product deleted");
      setIsDeleteOpen(false);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete product";
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-end gap-3">
        <a
          href={`/api/admin/products/${productId}/instagram-card`}
          target="_blank"
          rel="noreferrer"
          className="text-muted-foreground hover:text-primary transition-colors"
          title={`Generate Instagram card for ${productName}`}
          aria-label={`Generate Instagram card for ${productName}`}
        >
          <ScanQrCode className="w-4 h-4" />
        </a>
        <Link
          href={`/admin/products/${productId}/edit`}
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label={`Edit ${productName}`}
        >
          <Edit className="w-4 h-4" />
        </Link>
        <button
          type="button"
          onClick={() => setIsDeleteOpen(true)}
          className="text-muted-foreground hover:text-destructive transition-colors"
          aria-label={`Delete ${productName}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{productName}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the product, its options, and its variants. Products with past orders
              can&apos;t be deleted — you&apos;ll get an error if this one has any.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}