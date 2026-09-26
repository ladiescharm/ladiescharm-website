"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { WhatsAppIcon } from "@/components/svg/WhatsAppIcon";

export function MainPageNoticeBar() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(() => {
    try {
      const stored = localStorage.getItem("hide_main_notice");
      if (stored) {
        const dismissedAt = parseInt(stored, 10);
        if (Date.now() - dismissedAt < 12 * 60 * 60 * 1000) return true;
      }
    } catch { }
    return false;
  });

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("hide_main_notice", String(Date.now()));
    } catch { }
  };

  // The admin panel is chrome-free by design — belt and braces so this store
  // banner can never surface there no matter who mounts it.
  if (pathname?.startsWith("/admin")) return null;
  if (dismissed) return null;

  const whatsappUrl =
    "https://wa.me/923218865127?text=" +
    encodeURIComponent("Hi Ladies Charm! I would like to place an order via WhatsApp.");

  return (
    <div className="relative overflow-hidden border-b border-primary/30 bg-background text-foreground shadow-xs transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] sm:text-xs">
        <div className="flex-1 flex items-center justify-center sm:justify-start gap-2 tracking-wide flex-wrap">
          <span className="text-foreground/70">
            New items land constantly — can&apos;t find yours? Ask us on WhatsApp!
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 mx-auto sm:mx-0">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-full bg-[#22b761] text-secondary transition-colors shadow-xs"
          >
            <WhatsAppIcon className="w-3.5 h-3.5 fill-current" /> Order via WhatsApp
          </a>

          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 text-foreground/50 hover:text-foreground rounded-md transition-colors shrink-0"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
