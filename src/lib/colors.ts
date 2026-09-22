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