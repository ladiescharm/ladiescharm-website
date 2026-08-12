"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnnouncementConfig } from "@/lib/announcement";

export function AnnouncementPopup({ config }: { config: AnnouncementConfig["popup"] }) {
  const [open, setOpen] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  // Preload the poster in the background so the popup only opens once it
  // actually has something to show, instead of popping in blank/half-drawn
  // while the image is still fetching.
  useEffect(() => {
    if (!config.enabled || !config.imageUrl) return;

    setImageLoaded(false);
    const img = new window.Image();
    img.src = config.imageUrl;
    if (img.complete) {
      setImageLoaded(true);
    } else {
      img.onload = () => setImageLoaded(true);
    }
  }, [config.enabled, config.imageUrl]);

  useEffect(() => {
    // Disable standard announcement popup when customer visits via ?r=c referral URL
    const isReferralVisit =
      typeof window !== "undefined" &&
      (new URLSearchParams(window.location.search).get("r") === "c" ||
        window.location.search.includes("r=c"));

    if (isReferralVisit) {
      setOpen(false);
      return;
    }

    if (config.enabled && imageLoaded && window.location.pathname === "/") {
      setOpen(true);
    }
  }, [config.enabled, imageLoaded]);

  const isReferralVisit =
    typeof window !== "undefined" &&
    (new URLSearchParams(window.location.search).get("r") === "c" ||
      window.location.search.includes("r=c"));

  if (!config.enabled || isReferralVisit) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton
        overlayClassName="supports-backdrop-filter:backdrop-blur-none"
        className="max-w-sm p-0 overflow-hidden bg-transparent ring-0 sm:max-w-md"
      >
        <DialogTitle className="sr-only">{config.alt}</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={config.imageUrl}
          alt={config.alt}
          className="w-full h-auto rounded-xl"
        />
      </DialogContent>
    </Dialog>
  );
}
