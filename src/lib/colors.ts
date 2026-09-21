/** Returns `x` as a lowercase "#rrggbb" string, or null if it isn't a valid
 *  6-digit hex color. Used wherever an admin-picked swatch color is read from
 *  the client, a saved draft, or the database. */
export function normalizeHex(x: unknown): string | null {
  return typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x.trim()) ? x.trim().toLowerCase() : null;
}
