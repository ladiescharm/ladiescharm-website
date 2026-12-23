/**
 * Display-only title-casing, e.g. for PostEx operational city names which
 * come back inconsistently cased ("LAHORE", "rawalpindi", etc). Only meant
 * for what's shown to the user — never use the result as the stored/submitted
 * value, since PostEx's cityName matching should keep using their original casing.
 */
export function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 0,
  }).format(price);
}

/** Compact count: 950 → "950", 1200 → "1.2k", 1500000 → "1.5m". */
export function formatCompactCount(count: number): string {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  })
    .format(count)
    .toLowerCase();
}

/**
 * Round a price to the nearest psychologically appealing number ending in 9 or 5.
 * For prices < 10, keeps standard 2-decimal rounding.
 */
export function charmRound(price: number): number {
  if (price < 10) return Number(price.toFixed(2));
  const lowerTen = Math.floor(price / 10) * 10;
  const candidates = [
    lowerTen - 1,
    lowerTen + 5,
    lowerTen + 9,
    lowerTen + 15,
  ].filter(c => c > 0);

  let best = candidates[0];
  let minDiff = Math.abs(price - best);

  for (const c of candidates) {

    const diff = Math.abs(price - c);
    if (diff < minDiff - 0.5) {
      minDiff = diff;
      best = c;
    } else if (Math.abs(diff - minDiff) <= 0.5 && c % 10 === 9) {
      best = c;
    }
  }

  return best;
}

/**
 * The store's shared price-adjustment calculator (used by the admin bulk
 * price tool and the storefront sale display). Applies a percentage change —
 * positive to increase, negative to discount — then rounds, optionally to a
 * "charm" price. Kept here so the shown sale price always matches what the
 * bulk calculator produces.
 */
export function applyPercentage(
  current: number,
  percentage: number,
  charmRounding: boolean,
): number {
  const raw = current * (1 + percentage / 100);
  return Math.max(0, charmRounding ? charmRound(raw) : Math.round(raw * 100) / 100);
}

export const NEW_ARRIVAL_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/** Soft muted multi-tone swatch for a "Multicolor" value that has no single hex. */
export const MULTICOLOR_SWATCH =
  "conic-gradient(from 0deg, #e8735d, #f2a25b, #efcf62, #85b56e, #5f9bd6, #8c7bd4, #e8735d)";

export function isNewArrival(createdAt?: string): boolean {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() <= NEW_ARRIVAL_WINDOW_MS;
}

function createdAtMs(createdAt?: string): number {
  if (!createdAt) return 0;
  const ms = new Date(createdAt).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Returns items within the 14-day new-arrival window when any exist; otherwise
 * falls back to the latest `fallbackLimit` items sorted newest-first.
 */
export function filterNewArrivalsWithFallback<T extends { created_at?: string }>(
  items: T[],
  fallbackLimit = 8
): T[] {
  const recent = items.filter((item) => isNewArrival(item.created_at));
  if (recent.length > 0) return recent;

  return items
    .slice()
    .sort((a, b) => createdAtMs(b.created_at) - createdAtMs(a.created_at))
    .slice(0, Math.max(0, fallbackLimit));
}

export const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://ladiescharm.com";