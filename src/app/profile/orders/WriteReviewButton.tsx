"use client";

import { useTransition, useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { submitReview } from "@/app/actions/reviews";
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
import { Star, ImagePlus, X } from "lucide-react";

const MAX_IMAGES = 4;

export function WriteReviewButton({
  productId,
  orderItemId = null,
  productName,
  triggerClassName,
  triggerLabel = "Write a Review",
}: {
  productId: number;
  orderItemId?: number | null;
  productName: string;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Previews are created in the handlers that change `images`; the only job
  // of this effect is to revoke them on change/unmount (no setState here).
  useEffect(() => {
    return () => {
      previews.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previews]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const combined = [...images, ...files];
    const next = combined.length > MAX_IMAGES ? combined.slice(0, MAX_IMAGES) : combined;
    if (combined.length > MAX_IMAGES) toast.error(`You can attach up to ${MAX_IMAGES} photos.`);
    setImages(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
    e.target.value = "";
  };

  const removeImage = (idx: number) => {
    const next = images.filter((_, i) => i !== idx);
    setImages(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
  };

  const resetForm = () => {
    setRating(5);
    setHoverRating(0);
    setComment("");
    setImages([]);
    setPreviews([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      toast.error("Please select a rating.");
      return;
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.append("productId", String(productId));
      formData.append("rating", String(rating));
      formData.append("comment", comment);
      if (orderItemId) formData.append("orderItemId", String(orderItemId));
      images.forEach((file) => formData.append("images", file));

      const res = await submitReview(formData);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Review submitted! It will appear once approved.");
        resetForm();
        setIsOpen(false);
      }
    });
  };


  return (
    <Dialog open={isOpen} onOpenChange={(open) => { setIsOpen(open); if (!open) resetForm(); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={triggerClassName ?? "h-7 gap-1.5 px-2.5 text-xs"}>
          <Star className="h-3.5 w-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Write a Review</DialogTitle>
          <DialogDescription className="sr-only">
            Share your experience with this product by rating it and leaving a comment.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div>
            <p className="text-sm text-muted-foreground mb-3">
              Reviewing: <span className="font-medium text-foreground break-words">{productName}</span>
            </p>

            {/* Star Rating */}
            <div className="flex items-center gap-1 mb-4">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110 focus:outline-none"
                >
                  <Star
                    className={`w-7 h-7 ${star <= (hoverRating || rating)
                        ? "fill-star text-star"
                        : "fill-transparent text-muted-foreground/30"
                      }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="comment" className="text-sm font-medium text-foreground">
              Review Details
            </label>
            <Textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="resize-none"
              rows={4}
              placeholder="What did you like or dislike?"
            />
          </div>

          {/* Photos */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Add Photos <span className="text-muted-foreground font-normal">(optional, up to {MAX_IMAGES})</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {previews.map((url, idx) => (
                <div key={idx} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(idx)}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-overlay/60 text-overlay-foreground hover:bg-overlay/80"
                    aria-label="Remove photo"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}

              {images.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span className="text-[9px]">Add</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Submitting..." : "Submit Review"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
