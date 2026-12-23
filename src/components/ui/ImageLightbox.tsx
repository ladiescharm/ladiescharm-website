"use client"

import {
  Dialog,
  DialogContent,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, X } from "lucide-react"

interface ImageLightboxProps {
  open: boolean
  onClose: () => void
  src: string | undefined
  alt?: string
  onPrev?: () => void
  onNext?: () => void
}

/** Fullscreen image viewer backed by the shared Dialog (dark backdrop, scroll
 * lock, Escape close — consistent with every other modal in the app).
 * Overlay click closes. Prev/next only render when callbacks + a second
 * image are provided. */
export function ImageLightbox({
  open,
  onClose,
  src,
  alt,
  onPrev,
  onNext,
}: ImageLightboxProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-label="Image preview"
        overlayClassName="bg-overlay/60"
        className="flex h-full w-full max-w-none items-center justify-center gap-0 rounded-none bg-transparent p-4 ring-0 sm:max-w-none sm:p-8"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") onPrev?.();
          if (e.key === "ArrowRight") onNext?.();
        }}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt ?? ""}
            draggable={false}
            className="max-h-full max-w-full select-none rounded-xl object-contain shadow-2xl"
          />
        )}

        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close"
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-card text-foreground shadow-lg hover:bg-card/90"
          >
            <X className="h-5 w-5" />
          </Button>
        </DialogClose>

        {onPrev && onNext && (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous image"
              onClick={onPrev}
              className="absolute top-1/2 left-3 h-10 w-10 rounded-full bg-overlay-foreground/15 text-overlay-foreground hover:bg-overlay-foreground/25"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next image"
              onClick={onNext}
              className="absolute top-1/2 right-3 h-10 w-10 rounded-full bg-overlay-foreground/15 text-overlay-foreground hover:bg-overlay-foreground/25"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
