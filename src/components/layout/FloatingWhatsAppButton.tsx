"use client";

import React from "react";
import { WhatsAppIcon } from "@/components/svg/WhatsAppIcon";

export function FloatingWhatsAppButton() {
  const whatsappUrl =
    "https://wa.me/923218865127?text=" +
    encodeURIComponent("Hi Ladies Charm! I would like to inquire / place an order.");

  return (
    <div className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-50 flex items-center group lg:right-6 lg:bottom-6">
      {/* Tooltip text bubble */}
      <span className="mr-3 px-3 py-1.5 rounded-xl bg-charcoal text-white text-xs font-semibold shadow-md opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none hidden sm:inline-block whitespace-nowrap">
        Order via WhatsApp
      </span>

      {/* Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contact us on WhatsApp"
        className="flex items-center justify-center w-13 h-13 rounded-full bg-[#25D366] hover:bg-[#20ba5a] text-white shadow-lg transition-colors duration-200"
      >
        <WhatsAppIcon className="w-6 h-6 fill-current" />
      </a>
    </div>
  );
}
