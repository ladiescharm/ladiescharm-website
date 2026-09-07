"use client";

import { Marquee } from "@/components/shadcn-space/animations/marquee";
import { ANNOUNCEMENT_ICONS, type AnnouncementConfig } from "@/lib/announcement";

export function AnnouncementBar({ config }: { config: AnnouncementConfig["bar"] }) {
  if (!config.enabled || config.items.length === 0) return null;

  return (
    <div className="border-b border-primary/20 bg-gradient-to-r from-muted via-secondary to-muted text-foreground">
      <Marquee
        pauseOnHover
        repeat={4}
        className="py-2.5 [--duration:30s] [--gap:2rem]"
      >
        {config.items.map(({ icon, label, highlight, suffix }, j) => {
          const Icon = ANNOUNCEMENT_ICONS[icon];
          return (
            <span key={j} className="flex items-center gap-2 whitespace-nowrap text-[11px] sm:text-xs">
              <span className="flex items-center gap-1.5 tracking-wide">
                <Icon className="h-3.5 w-3.5 shrink-0 text-accent-foreground" strokeWidth={2} />
                <span className="text-foreground/70">{label}</span>
                <span className="font-semibold text-accent-foreground">{highlight}</span>
                {suffix && <span className="text-foreground/70">{suffix}</span>}
              </span>
            </span>
          );
        })}
      </Marquee>
    </div>
  );
}
