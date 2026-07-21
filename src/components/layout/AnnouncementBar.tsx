"use client";

import { MapPin, Percent, Gamepad2, Ticket } from "lucide-react";

const announcements = [
  { Icon: MapPin, label: "Visit us at Expo Lahore", highlight: "14–16 Aug" },
  { Icon: Percent, label: "Exhibition special —", highlight: "Up to 50% Off" },
  { Icon: Gamepad2, label: "Fun", highlight: "Games", suffix: "at our stall" },
  { Icon: Ticket, label: "Grab", highlight: "Exclusive Coupons", suffix: "on-site" },
];

export function AnnouncementBar() {
  return (
    <div className="relative overflow-hidden border-b border-rose-petal/30 bg-gradient-to-r from-velvet via-[#9C4E72] to-velvet text-ivory">
      <div className="animate-marquee hover:[animation-play-state:paused] flex items-center gap-8 whitespace-nowrap py-2.5 text-[11px] sm:text-xs">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="flex shrink-0 items-center gap-8">
            {announcements.map(({ Icon, label, highlight, suffix }, j) => (
              <span key={j} className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 tracking-wide">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-blush" strokeWidth={2} />
                  <span className="text-blush/80">{label}</span>
                  <span className="font-semibold text-white">{highlight}</span>
                  {suffix && <span className="text-blush/80">{suffix}</span>}
                </span>
                <span aria-hidden="true" className="text-rose-petal/50">✦</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
