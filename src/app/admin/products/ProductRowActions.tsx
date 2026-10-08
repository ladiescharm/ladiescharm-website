"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Edit, ExternalLink, Loader2, Plus, Send, Trash2, X } from "lucide-react";
import { FaInstagram, FaWhatsapp } from "react-icons/fa";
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
import { syncProductToMetaCatalog, removeProductFromMetaCatalog } from "@/app/actions/meta-catalog";
import { setSuffix } from "@/lib/meta-catalog";
import { deleteProduct } from "./actions";
import { InstagramPostDialog } from "./InstagramPostDialog";
import { DarazPostDialog } from "./DarazPostDialog";

const actionBtnClass =
  "relative flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors disabled:opacity-60";

export function ProductRowActions({
  productId,
  productName,
  slug,
  darazId,
  whatsappPushedAt,
}: {
  productId: number;
  productName: string;
  slug: string;
  darazId: number | null;
  whatsappPushedAt: string | null;
}) {
  const router = useRouter();
  const [isPostOpen, setIsPostOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRemoveWpOpen, setIsRemoveWpOpen] = useState(false);
  const [isDarazOpen, setIsDarazOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleWhatsApp = async () => {
    setIsSyncing(true);
    try {
      const result = await syncProductToMetaCatalog(productId);
      if (!result.success) throw new Error(result.error);
      toast.success(
        `Sent ${result.items} variant${result.items === 1 ? "" : "s"} to the WhatsApp catalog${setSuffix(result.sets)}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sync to WhatsApp");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRemoveWhatsApp = async () => {
    setIsSyncing(true);
    try {
      const result = await removeProductFromMetaCatalog(productId);
      if (!result.success) throw new Error(result.error);
      toast.success("Removed from the WhatsApp catalog");
      setIsRemoveWpOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove from WhatsApp");
    } finally {
      setIsSyncing(false);
    }
  };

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
        {whatsappPushedAt ? (
        <button
          type="button"
          onClick={() => setIsRemoveWpOpen(true)}
          disabled={isSyncing}
          className={actionBtnClass}
          title={`Remove ${productName} from the WhatsApp catalog`}
          aria-label={`Remove ${productName} from the WhatsApp catalog`}
        >
          <FaWhatsapp className="h-3.5 w-3.5" />
          <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-destructive/15 text-destructive ring-1 ring-border">
            <X className="h-2.5 w-2.5" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleWhatsApp}
          disabled={isSyncing}
          className={actionBtnClass}
          title={`Send ${productName} to the WhatsApp catalog`}
          aria-label={`Send ${productName} to the WhatsApp catalog`}
        >
          <FaWhatsapp className="h-3.5 w-3.5" />
          <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-border">
            {isSyncing ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
            ) : (
              <Plus className="h-2.5 w-2.5" />
            )}
          </span>
        </button>
      )}
        <button
          type="button"
          onClick={() => setIsPostOpen(true)}
          className={actionBtnClass}
          title={`Post ${productName} to Instagram`}
          aria-label={`Post ${productName} to Instagram`}
        >
          <FaInstagram className="h-3.5 w-3.5" />
          <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-border">
            <Send className="h-2 w-2" />
          </span>
        </button>
        {darazId != null ? (
          <Link
            href={`https://www.daraz.pk/products/-i${darazId}.html`}
            target="_blank"
            title="Open in Daraz"
            className={actionBtnClass}
          >
            <DarazIcon className="h-3.5 w-3.5" />
            <ExternalLink className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setIsDarazOpen(true)}
            className={actionBtnClass}
            title={`Post ${productName} to Daraz`}
            aria-label={`Post ${productName} to Daraz`}
          >
            <DarazIcon className="h-3.5 w-3.5" />
            <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-border">
              <Plus className="h-2.5 w-2.5" />
            </span>
          </button>
        )}
        <Link
          href={`/product/${slug}`}
          target="_blank"
          title="Open product page"
          className={actionBtnClass}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <Link
          href={`/admin/products/${productId}/edit`}
          target="_blank"
          rel="noopener"
          className={actionBtnClass}
          aria-label={`Edit ${productName}`}
        >
          <Edit className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={() => setIsDeleteOpen(true)}
          className={actionBtnClass}
          aria-label={`Delete ${productName}`}
        >
          <Trash2 className="h-3.5 w-3.5" />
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

      <AlertDialog open={isRemoveWpOpen} onOpenChange={setIsRemoveWpOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove &quot;{productName}&quot; from WhatsApp?</AlertDialogTitle>
            <AlertDialogDescription>
              Deletes the catalog item from Meta. Repost it any time with the WhatsApp button.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSyncing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveWhatsApp}
              disabled={isSyncing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Remove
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