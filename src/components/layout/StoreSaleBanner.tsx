"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";

interface StoreSaleBannerProps {
  storeSale: { name: string; discountPercent: number; endsAt: string } | null;
}

/**
 * Slim site-wide banner shown while a store-wide sale is live. Renders the
 * relative percentage against the live store_sales singleton and a live
 * tick-down to its ends_at. Hidden entirely when no sale is active.
 */
export function StoreSaleBanner({ storeSale }: StoreSaleBannerProps) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!storeSale) return;
    const initialId = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(initialId);
      clearInterval(id);
    };
  }, [storeSale]);

  if (!storeSale) return null;

  const remaining =
    now !== null ? Math.max(0, new Date(storeSale.endsAt).getTime() - now) : 0;
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="relative overflow-hidden border-b border-banner-foreground/10 bg-linear-to-r from-banner-from via-banner-via to-banner-to text-banner-foreground">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] sm:text-xs tracking-wide">
        <span className="font-semibold uppercase tracking-[0.15em]">
          {storeSale.name}
        </span>
        <span className="text-banner-foreground/90">
          {storeSale.discountPercent}% Off Store-Wide
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3 w-3" />
          <span className="font-mono tabular-nums font-medium">
            {now !== null && (
              <>
                {days > 0 && <>{pad(days)}d </>}
                {pad(hours)}:{pad(minutes)}:{pad(seconds)}
              </>
            )}
          </span>
        </span>
        <Link
          href="/shop"
          className="uppercase font-semibold tracking-[0.15em] underline underline-offset-4 decoration-banner-foreground/50 hover:decoration-banner-foreground transition-colors"
        >
          Shop Now
        </Link>
      </div>
    </div>
  );
}
