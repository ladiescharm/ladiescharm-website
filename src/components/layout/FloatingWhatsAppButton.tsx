"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { WhatsAppIcon } from "@/components/svg/WhatsAppIcon";

const emptySubscribe = () => () => {};
const getServerNoticeSnapshot = (): boolean | null => null;
const getStoredNoticeDismissed = (): boolean | null => {
  if (typeof window === "undefined") return false;
  try {
    const stored = localStorage.getItem("hide_main_notice");
    if (stored) {
      const dismissedAt = parseInt(stored, 10);
      if (Date.now() - dismissedAt < 12 * 60 * 60 * 1000) {
        return true;
      }
    }
  } catch { }
  return false;
};

export function FloatingWhatsAppButton() {
  const pathname = usePathname();
  const whatsappUrl =
    "https://wa.me/923218865127?text=" +
    encodeURIComponent("Hi Ladies Charm! I would like to place an order via WhatsApp.");

  // Same notice, same 12h dismissal as the old top banner — anyone who
  // dismissed it there stays dismissed. null = not read yet: nothing renders
  // for the side bubble during SSR/hydration, so dismissed users never see
  // a flash and hydration matches the server HTML cleanly.
  const storedDismissed = useSyncExternalStore(
    emptySubscribe,
    getStoredNoticeDismissed,
    getServerNoticeSnapshot
  );
  const [dismissedNow, setDismissedNow] = useState(false);
  const noticeDismissed = storedDismissed === null ? null : storedDismissed || dismissedNow;

  const dismissNotice = () => {
    setDismissedNow(true);
    try {
      localStorage.setItem("hide_main_notice", String(Date.now()));
    } catch { }
  };

  // Product pages float a fixed mobile add-to-cart strip above the bottom
  // nav, so the WhatsApp button rides higher there to clear it. Desktop is
  // unaffected (the strip is lg:hidden).
  const isProductPage = pathname?.startsWith("/product/") ?? false;

  return (
    <div
      className={`fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-50 flex items-center group lg:right-6 lg:bottom-6 ${
        isProductPage ? "bottom-[calc(env(safe-area-inset-bottom)+9rem)]" : ""
      }`}
    >
      {noticeDismissed === null ? null : noticeDismissed ? (
        // Hover label, styled like TooltipContent
        <span className="relative mr-3 max-w-[calc(100vw-6.5rem)] rounded-md bg-foreground px-3 py-1.5 text-xs font-semibold text-background shadow-md opacity-0 transition-opacity duration-300 pointer-events-none group-hover:opacity-100 hidden sm:inline-block whitespace-nowrap after:absolute after:top-1/2 after:-right-1 after:size-2.5 after:-translate-y-1/2 after:rotate-45 after:rounded-xs after:bg-foreground">
          Order via WhatsApp
        </span>
      ) : (
        // Notice bubble — tooltip-shaped, rides next to the WhatsApp button
        <div className="relative mr-3 flex items-start gap-2 max-w-[calc(100vw-6.5rem)] sm:max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md after:absolute after:top-1/2 after:-right-1 after:size-2.5 after:-translate-y-1/2 after:rotate-45 after:rounded-xs after:bg-foreground">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="leading-snug hover:underline"
          >
            New items land constantly — can&apos;t find yours?{" "}
            <span className="font-semibold text-whatsapp">Ask us on WhatsApp!</span>
          </a>
          <button
            type="button"
            onClick={dismissNotice}
            aria-label="Dismiss notice"
            className="shrink-0 p-0.5 text-background/50 hover:text-background transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contact us on WhatsApp"
        className="flex items-center justify-center w-13 h-13 rounded-full bg-whatsapp text-whatsapp-foreground shadow-lg transition-colors duration-200"
      >
        <WhatsAppIcon className="w-6 h-6 fill-current" />
      </a>
    </div>
  );
}
