"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Send } from "lucide-react";
import { FaInstagram } from "react-icons/fa";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getInstagramPostDraft, postToInstagram } from "./actions";

const MAX_CAROUSEL = 20;

/** Image picker + caption editor for posting a product to Instagram. The
 * Instagram card is always included and posts last (after selected pics). */
export function InstagramPostDialog({
  productId,
  productName,
  open,
  onOpenChange,
}: {
  productId: number;
  productName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [images, setImages] = useState<{ url: string; label: string }[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [includeCard, setIncludeCard] = useState(true);
  const [caption, setCaption] = useState("");
  const [posting, setPosting] = useState(false);
  const loading = images.length === 0 && !failed;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getInstagramPostDraft(productId).then((draft) => {
      if (cancelled) return;
      if ("error" in draft) {
        setFailed(true);
        toast.error(draft.error);
        return;
      }
      setImages(draft.images);
      setSelected(new Set(draft.images.map((img) => img.url)));
      setCaption(draft.caption);
    });
    return () => {
      cancelled = true;
    };
  }, [open, productId]);

  const itemCount = selected.size + (includeCard ? 1 : 0);
  const isCarousel = itemCount > 1;

  const toggle = (url: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const maxImages = includeCard ? MAX_CAROUSEL - 1 : MAX_CAROUSEL;
      if (next.has(url)) next.delete(url);
      else if (next.size < maxImages) next.add(url);
      else toast.error(`Instagram carousels support up to ${MAX_CAROUSEL} images.`);
      return next;
    });
  };

  const selectedOrder = (url: string) => {
    let n = 0;
    for (const u of selected) {
      n += 1;
      if (u === url) return n;
    }
    return null;
  };

  const handlePost = async () => {
    if (posting) return;
    if (itemCount === 0) {
      toast.error("Pick at least one image to post.");
      return;
    }
    setPosting(true);
    try {
      // Preserve original image order for the selected set.
      const ordered = images.filter((img) => selected.has(img.url)).map((img) => img.url);
      const result = await postToInstagram(productId, { caption, imageUrls: ordered, includeCard });
      if (result?.error) throw new Error(result.error);
      toast.success(`Posted "${productName}" to Instagram`);
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post to Instagram");
    } finally {
      setPosting(false);
    }
  };

  const tile = (url: string, label: string, order: number | null) => (
    <button
      key={url}
      type="button"
      onClick={() => toggle(url)}
      className={cn(
        "group relative aspect-square overflow-hidden rounded-lg ring-1 ring-foreground/10 transition-shadow",
        order !== null ? "ring-2 ring-primary" : "hover:ring-foreground/30"
      )}
      aria-pressed={order !== null}
      aria-label={`${order !== null ? "Remove" : "Add"} ${label}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={label} className="h-full w-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 truncate bg-overlay/50 px-1.5 py-0.5 text-left text-[9px] font-medium text-overlay-foreground">
        {label}
      </span>
      {order !== null && (
        <span className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {order}
        </span>
      )}
      {order === null && (
        <span className="absolute top-1.5 right-1.5 hidden h-5 w-5 place-items-center rounded-full bg-background/80 text-foreground group-hover:grid">
          <Check className="h-3 w-3" />
        </span>
      )}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Dialogs render in a portal, but React still bubbles portal events up
          the component tree — stop them here so clicking inside the popup
          can't reach the hero gallery's onClick and open the lightbox. */}
      <DialogContent
        className="sm:max-w-lg"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>Post &quot;{productName}&quot; to Instagram</DialogTitle>
          <DialogDescription>
            Choose the photos to post — the Instagram card, if included, posts last. Caption is editable.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="grid place-items-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="max-h-72 overflow-y-auto">
              <div className="grid grid-cols-3 gap-2 p-0.5">
                {images.map((img) => tile(img.url, img.label, selectedOrder(img.url)))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-lg border border-input px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={includeCard}
                onChange={(e) => setIncludeCard(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span className="flex items-center gap-2">
                <FaInstagram className="h-4 w-4 text-primary" />
                Include Instagram card — posts last
              </span>
            </label>

            <div className="space-y-1.5">
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, 2200))}
                rows={5}
                className="w-full min-w-0 resize-y rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                placeholder="Caption…"
              />
              <p className="text-right text-[11px] tabular-nums text-muted-foreground">
                {caption.length} / 2200
              </p>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={posting || loading}>
            Cancel
          </Button>
          <Button onClick={handlePost} disabled={posting || loading}>
            {posting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {posting ? "Posting…" : isCarousel ? `Post as carousel (${itemCount})` : "Post card"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}