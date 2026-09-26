/** Sentinel value stored in the `hex` column for a multicolor option value;
 *  the display name lives in `value`. */
export const MULTICOLOR_HEX = "multicolor";

/** True when a stored/displayed hex is the multicolor sentinel. */
export function isMulticolorHex(hex: unknown): boolean {
  return typeof hex === "string" && hex.trim().toLowerCase() === MULTICOLOR_HEX;
}

/** Returns `x` as a lowercase "#rrggbb" string, or the multicolor sentinel, or
 *  null if neither. Used wherever an admin-picked swatch color is read from
 *  the client, a saved draft, or the database. */
export function normalizeHex(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const t = x.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(t) ? t : t === MULTICOLOR_HEX ? MULTICOLOR_HEX : null;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Below this HSL saturation a swatch reads as grey/ivory/beige, not as a hue. */
const NEUTRAL_SATURATION = 0.12;

/** [hue 0–360, saturation 0–1, lightness 0–1]. Hue is 0 for neutrals. */
function hsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  // d is 0 whenever l is 0 or 1, so the denominator can never divide by zero.
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h = d === 0 ? 0 : 60 * (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return [h, s, l];
}

/** 0 neutrals, 1 chromatic, 2 no hex to sort by, 3 multicolor. */
function colorRank(hex: string | null | undefined): number {
  if (isMulticolorHex(hex)) return 3;
  const h = normalizeHex(hex);
  if (!h) return 2;
  return hsl(h)[1] < NEUTRAL_SATURATION ? 0 : 1;
}

export interface ColorOptionValue {
  value: string;
  hex?: string | null;
}

/**
 * Orders color options as a spectrum rather than alphabetically: neutrals first
 * (black → white), then chromatic by hue (red → orange → yellow → green → blue
 * → violet), then options with no swatch hex, multicolor last. Neutral ties fall
 * back to lightness, chromatic ties to hue then lightness, and the name breaks
 * any remaining tie so the order is stable.
 */
export function compareColorOptions(a: ColorOptionValue, b: ColorOptionValue): number {
  const rank = colorRank(a.hex) - colorRank(b.hex);
  if (rank !== 0) return rank;

  const ha = normalizeHex(a.hex);
  const hb = normalizeHex(b.hex);
  if (ha?.startsWith("#") && hb?.startsWith("#")) {
    const [hueA, , lightA] = hsl(ha);
    const [hueB, , lightB] = hsl(hb);
    return hueA - hueB || lightA - lightB || collator.compare(a.value, b.value);
  }
  return collator.compare(a.value, b.value);
}