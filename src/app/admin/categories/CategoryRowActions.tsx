"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Edit, Loader2, Trash2 } from "lucide-react";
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
import { deleteCategory } from "./actions";

export function CategoryRowActions({
  categoryId,
  categoryName,
  productCount,
}: {
  categoryId: number;
  categoryName: string;
  productCount: number;
}) {
  const router = useRouter();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteCategory(categoryId);
      if (result.error) throw new Error(result.error);
      toast.success("Category deleted");
      setIsDeleteOpen(false);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete category";
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-end gap-3">
        <Link
          href={`/admin/categories/${categoryId}/edit`}
          target="_blank"
          rel="noopener"
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label={`Edit ${categoryName}`}
        >
          <Edit className="w-4 h-4" />
        </Link>
        <button
          type="button"
          onClick={() => setIsDeleteOpen(true)}
          className="text-muted-foreground hover:text-destructive transition-colors"
          aria-label={`Delete ${categoryName}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{categoryName}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {productCount > 0
                ? `This category has ${productCount} product${productCount !== 1 ? "s" : ""} in it and can't be deleted until those are moved or removed.`
                : "This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting || productCount > 0}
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