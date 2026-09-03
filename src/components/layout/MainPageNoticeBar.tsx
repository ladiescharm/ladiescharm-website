"use client";

import { useState, useEffect } from "react";
import { Sparkles, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/svg/WhatsAppIcon";

export function MainPageNoticeBar() {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("hide_main_notice");
      if (stored) {
        const dismissedAt = parseInt(stored, 10);
        if (Date.now() - dismissedAt < 12 * 60 * 60 * 1000) return;
      }
    } catch (e) { }
    setDismissed(false);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("hide_main_notice", String(Date.now()));
    } catch (e) { }
  };

  if (dismissed) return null;

  const whatsappUrl =
    "https://wa.me/923218865127?text=" +
    encodeURIComponent("Hi Ladies Charm! I would like to place an order via WhatsApp.");

  return (
    <div className="relative overflow-hidden border-b border-emerald-800/40 bg-linear-to-r from-[#0b241c] via-[#143d2f] to-[#0b241c] text-emerald-100 shadow-xs transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] sm:text-xs">
        <div className="flex-1 flex items-center justify-center sm:justify-start gap-2 tracking-wide flex-wrap">
          <span>
            We're constantly adding new items — if you can't find what you're looking for, reach out to us on WhatsApp!
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 mx-auto sm:mx-0">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-full bg-[#25D366] hover:bg-[#20ba5a] text-white transition-colors shadow-xs"
          >
            <WhatsAppIcon className="w-3.5 h-3.5 fill-current" /> Order via WhatsApp
          </a>

          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 text-emerald-300/80 hover:text-white rounded-md transition-colors shrink-0"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
