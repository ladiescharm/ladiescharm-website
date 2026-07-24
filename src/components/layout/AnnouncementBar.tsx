"use client";

import { ANNOUNCEMENT_ICONS, type AnnouncementConfig } from "@/lib/announcement";

export function AnnouncementBar({ config }: { config: AnnouncementConfig["bar"] }) {
  if (!config.enabled || config.items.length === 0) return null;

  return (
    <div className="relative overflow-hidden border-b border-rose-petal/30 bg-gradient-to-r from-velvet via-[#9C4E72] to-velvet text-ivory">
      <div className="animate-marquee hover:[animation-play-state:paused] flex items-center gap-8 whitespace-nowrap py-2.5 text-[11px] sm:text-xs">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="flex shrink-0 items-center gap-8">
            {config.items.map(({ icon, label, highlight, suffix }, j) => {
              const Icon = ANNOUNCEMENT_ICONS[icon];
              return (
                <span key={j} className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 tracking-wide">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-blush" strokeWidth={2} />
                    <span className="text-blush/80">{label}</span>
                    <span className="font-semibold text-white">{highlight}</span>
                    {suffix && <span className="text-blush/80">{suffix}</span>}
                  </span>
                  <span aria-hidden="true" className="text-rose-petal/50">✦</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
