/**
 * Catalog "issues": data-quality problems worth fixing before a product can
 * sell (or before its margin makes sense).
 *
 * Pure and framework-free on purpose — the products grid calls this from the
 * client (so an inline edit clears the issue immediately) and the products
 * page calls it on the server for the header count. Same function, no drift.
 *
 * To add a check: push one entry onto PRODUCT_ISSUE_CHECKS. Nothing else.
 */

export type ProductIssueKey =
  | "missing-cost"
  | "cost-over-price"
  | "missing-price"
  | "out-of-stock"
  | "variant-out-of-stock"
  | "missing-image"
  | "missing-category"
  | "missing-sku";

export interface ProductIssue {
  key: ProductIssueKey;
  label: string;
  /** Extra context for the report, e.g. which variants are affected. */
  detail?: string;
}

/**
 * Structural subset of the grid's ProductRow. Declared here (not imported) so
 * this module stays independent of the client component that owns the row
 * shape — ProductRow satisfies it structurally.
 */
export interface IssueableProduct {
  image: string | null;
  sku: string | null;
  categoryId: string;
  stock: number;
  price: number | null;
  cost: number | null;
  description: string;
  variants: { label: string; price: number; cost: number | null; stock: number; sku: string | null }[];
}

export interface ProductIssueCheck {
  key: ProductIssueKey;
  label: string;
  test: (p: IssueableProduct) => boolean;
  /** Optional extra context, only used when `test` passes. */
  detail?: (p: IssueableProduct) => string | undefined;
}

/** Variants a shopper can pick but that have no stock behind them. */
const emptyVariants = (p: IssueableProduct) =>
  p.variants.filter((v) => v.stock <= 0).map((v) => v.label);

const isVariantProduct = (p: IssueableProduct) => p.variants.length > 0;

/**
 * The price/cost pairs that actually transact. Cost lives on the variant for
 * variant products (the product row's own cost is forced to null there), so
 * comparing product-level fields alone would report every variant product as
 * un-costed.
 */
function priceCostPairs(p: IssueableProduct): { price: number; cost: number | null }[] {
  return isVariantProduct(p)
    ? p.variants.map((v) => ({ price: v.price, cost: v.cost }))
    : [{ price: p.price ?? 0, cost: p.cost }];
}

export const PRODUCT_ISSUE_CHECKS: readonly ProductIssueCheck[] = [
  {
    key: "missing-cost",
    label: "No cost",
    // null only — cost 0 is a real value (free sample/gift), per page.tsx.
    test: (p) => priceCostPairs(p).some((x) => x.cost == null),
  },
  {
    key: "cost-over-price",
    label: "Cost ≥ price",
    // Negative margin: you'd lose money on every sale.
    test: (p) =>
      priceCostPairs(p).some((x) => x.cost != null && x.price > 0 && x.cost >= x.price),
  },
  {
    key: "missing-price",
    label: "No price",
    // page.tsx already normalizes a 0/negative price to null for simple
    // products, so a null here means genuinely unpriced.
    test: (p) =>
      isVariantProduct(p) ? p.variants.some((v) => !(v.price > 0)) : p.price == null,
  },
  {
    key: "out-of-stock",
    label: "Out of stock",
    // `stock` is the TOTAL (mapProduct sums variant stock), i.e. the same
    // number deriveStatus() puts in the grid's Status column — so this can
    // never contradict it.
    test: (p) => p.stock <= 0,
  },
  {
    key: "variant-out-of-stock",
    label: "Variant out of stock",
    // Only when the product is still sellable overall — otherwise the total
    // check above already says it, and listing every variant would be noise.
    test: (p) => p.stock > 0 && emptyVariants(p).length > 0,
    detail: (p) => {
      const names = emptyVariants(p);
      if (names.length === 0) return undefined;
      return names.length === 1 ? names[0] : `${names.length} variants: ${names.join(", ")}`;
    },
  },
  { key: "missing-image", label: "No image", test: (p) => !p.image },
  { key: "missing-category", label: "No category", test: (p) => !p.categoryId },
  {
    key: "missing-sku",
    label: "No SKU",
    test: (p) =>
      isVariantProduct(p)
        ? p.variants.some((v) => !v.sku?.trim())
        : !p.sku?.trim(),
  },
];

export function getProductIssues(p: IssueableProduct): ProductIssue[] {
  return PRODUCT_ISSUE_CHECKS.filter((c) => c.test(p)).map((c) => ({
    key: c.key,
    label: c.label,
    detail: c.detail?.(p),
  }));
}

export function hasProductIssues(p: IssueableProduct): boolean {
  return PRODUCT_ISSUE_CHECKS.some((c) => c.test(p));
}
