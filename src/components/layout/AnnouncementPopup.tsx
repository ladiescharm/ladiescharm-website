"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";

export function AnnouncementPopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (window.location.pathname === '/')
      setOpen(true);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton
        className="max-w-sm p-0 overflow-hidden bg-transparent ring-0 sm:max-w-md"
      >
        <DialogTitle className="sr-only">
          Visit us at Expo Lahore, 14–16 Aug
        </DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/announcement.png"
          alt="Visit our stall at Expo Lahore, 14-16 Aug. Up to 50% off, games and coupons."
          className="w-full h-auto rounded-xl"
        />
      </DialogContent>
    </Dialog>
  );
}
