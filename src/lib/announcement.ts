import {
  MapPin,
  Percent,
  Gamepad2,
  Ticket,
  Truck,
  Gift,
  Tag,
  Megaphone,
  Sparkles,
  Clock,
  Zap,
  ShoppingBag,
  Heart,
  Star,
} from "lucide-react";

// ── Icon registry ───────────────────────────────────────────────────────────
// A fixed, curated set of icons the admin can pick from for each bar item —
// stored as a string key (not a component) so it round-trips through JSON in
// store_settings. Add new keys here to expand the picker.
export const ANNOUNCEMENT_ICONS = {
  MapPin,
  Percent,
  Gamepad2,
  Ticket,
  Truck,
  Gift,
  Tag,
  Megaphone,
  Sparkles,
  Clock,
  Zap,
  ShoppingBag,
  Heart,
  Star,
} as const;

export type AnnouncementIconKey = keyof typeof ANNOUNCEMENT_ICONS;
export const ANNOUNCEMENT_ICON_KEYS = Object.keys(ANNOUNCEMENT_ICONS) as AnnouncementIconKey[];

// ── Config shape ─────────────────────────────────────────────────────────────

export interface AnnouncementBarItem {
  icon: AnnouncementIconKey;
  label: string;
  highlight: string;
  suffix?: string;
}

export interface AnnouncementConfig {
  bar: {
    enabled: boolean;
    items: AnnouncementBarItem[];
  };
  popup: {
    enabled: boolean;
    imageUrl: string;
    alt: string;
  };
}

// Mirrors the original hardcoded content exactly, so nothing changes visually
// until an admin edits it.
export const DEFAULT_ANNOUNCEMENT_CONFIG: AnnouncementConfig = {
  bar: {
    enabled: true,
    items: [
      { icon: "Sparkles", label: "3,000+ items across all categories available on", highlight: "20 Aug" },
      { icon: "MapPin", label: "Visit us at Expo Lahore", highlight: "14–16 Aug" },
      { icon: "Percent", label: "Exhibition special —", highlight: "Up to 50% Off" },
      { icon: "Gamepad2", label: "Fun", highlight: "Games", suffix: "at our stall" },
      { icon: "Ticket", label: "Grab", highlight: "Exclusive Coupons", suffix: "on-site" },
    ],
  },
  popup: {
    enabled: true,
    imageUrl: "/announcement.png",
    alt: "Visit our stall at Expo Lahore, 14-16 Aug. Up to 50% off, games and coupons.",
  },
};

/**
 * Merges saved (possibly partial/stale) JSON over the defaults — same
 * fallback strategy as mergeShippingConfig in lib/shipping.ts — so a
 * missing/corrupt key or a field added later never crashes on old saved
 * settings.
 */
export function mergeAnnouncementConfig(
  saved: Partial<AnnouncementConfig> | null | undefined
): AnnouncementConfig {
  if (!saved) return DEFAULT_ANNOUNCEMENT_CONFIG;

  const items = Array.isArray(saved.bar?.items) && saved.bar!.items.length > 0
    ? saved.bar!.items.filter((i) => i && ANNOUNCEMENT_ICONS[i.icon as AnnouncementIconKey])
    : DEFAULT_ANNOUNCEMENT_CONFIG.bar.items;

  return {
    bar: {
      enabled: saved.bar?.enabled ?? DEFAULT_ANNOUNCEMENT_CONFIG.bar.enabled,
      items: items.length > 0 ? items : DEFAULT_ANNOUNCEMENT_CONFIG.bar.items,
    },
    popup: {
      enabled: saved.popup?.enabled ?? DEFAULT_ANNOUNCEMENT_CONFIG.popup.enabled,
      imageUrl: saved.popup?.imageUrl || DEFAULT_ANNOUNCEMENT_CONFIG.popup.imageUrl,
      alt: saved.popup?.alt || DEFAULT_ANNOUNCEMENT_CONFIG.popup.alt,
    },
  };
}
