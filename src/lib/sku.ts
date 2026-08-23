// Single source of truth for SKUs — always derived from the product title,
// never trusted from user/AI input.

/** "100pcs Colorful Beads!" → "100PCS-COLORFUL-BEADS" (capped at 40 chars). */
export function generateSkuFromTitle(title: string): string {
  return String(title ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Variant SKU = title-derived base + lowercased option values as suffix. */
export function buildVariantSkuFromCombo(
  combo: Record<string, string>,
  base: string
): string {
  const suffix = Object.values(combo)
    .filter(Boolean)
    .map((value) =>
      value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
    )
    .filter(Boolean)
    .join("-");

  const trimmedBase = String(base ?? "").trim();
  if (!trimmedBase && !suffix) return "";
  return trimmedBase ? `${trimmedBase}${suffix ? `-${suffix}` : ""}` : suffix;
}
