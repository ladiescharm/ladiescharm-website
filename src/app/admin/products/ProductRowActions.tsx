"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Edit, Loader2, Plus, Trash2 } from "lucide-react";
import { FaInstagram } from "react-icons/fa";
import { DarazIcon } from "@/components/svg/DarazIcon";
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
import { InstagramPostDialog } from "./InstagramPostDialog";
import { DarazPostDialog } from "./DarazPostDialog";

export function ProductRowActions({
  productId,
  productName,
  darazId,
}: {
  productId: number;
  productName: string;
  darazId: number | null;
}) {
  const router = useRouter();
  const [isPostOpen, setIsPostOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDarazOpen, setIsDarazOpen] = useState(false);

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
        <button
          type="button"
          onClick={() => setIsPostOpen(true)}
          className="relative text-muted-foreground hover:text-primary transition-colors"
          title={`Post ${productName} to Instagram`}
          aria-label={`Post ${productName} to Instagram`}
        >
          <FaInstagram className="w-4 h-4" />
          <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-border">
            <Plus className="h-2.5 w-2.5" />
          </span>
        </button>
        {darazId == null && (
          <button
            type="button"
            onClick={() => setIsDarazOpen(true)}
            className="relative text-muted-foreground hover:text-primary transition-colors"
            title={`Post ${productName} to Daraz`}
            aria-label={`Post ${productName} to Daraz`}
          >
            <DarazIcon className="w-4 h-4" />
            <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-border">
              <Plus className="h-2.5 w-2.5" />
            </span>
          </button>
        )}
        <Link
          href={`/admin/products/${productId}/edit`}
          target="_blank"
          rel="noopener"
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

      <InstagramPostDialog
        productId={productId}
        productName={productName}
        open={isPostOpen}
        onOpenChange={setIsPostOpen}
      />

      <DarazPostDialog
        productId={productId}
        productName={productName}
        open={isDarazOpen}
        onOpenChange={setIsDarazOpen}
      />
    </>
  );
}