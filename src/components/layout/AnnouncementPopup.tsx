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

  useEffect(() => {
    if (config.enabled && window.location.pathname === '/')
      setOpen(true);
  }, [config.enabled]);

  if (!config.enabled) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton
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
