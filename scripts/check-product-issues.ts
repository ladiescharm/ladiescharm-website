// Runnable with: node scripts/check-product-issues.ts
// No test framework in this repo; Node 26 executes TypeScript directly.
//
// Calls getProductIssues() from production code rather than restating the
// rules. What that guards is the FUNCTION, not its call sites: the
// per-product-shape cost/price resolution (cost lives on the variant for
// variant products, so a product-level-only check would flag every variant
// product as un-costed), the null-vs-zero distinction for cost, and the
// total-vs-per-variant stock split.
//
// Every case below passes a literal shape; no caller is imported or executed.

import {
  getProductIssues,
  hasProductIssues,
  type IssueableProduct,
  type ProductIssueKey,
} from "../src/lib/product-issues.ts";

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    console.error(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
    failures++;
  }
}

/** A fully-populated simple product — override to isolate one field. */
const simple = (over: Partial<IssueableProduct> = {}): IssueableProduct => ({
  image: "/img.png",
  sku: "SKU-1",
  categoryId: "3",
  stock: 10,
  price: 1000,
  cost: 400,
  description: "Nice",
  variants: [],
  ...over,
});

/** `stock` on a variant product is the TOTAL, as mapProduct computes it. */
const variant = (over: Partial<IssueableProduct> = {}): IssueableProduct =>
  simple({
    // product-level cost is forced to null for variant products by page.tsx
    cost: null,
    price: null,
    stock: 7, // 5 + 2
    variants: [
      { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
      { label: "Blue / L", price: 1200, cost: 500, stock: 2, sku: "V-2" },
    ],
    ...over,
  });

const keys = (p: IssueableProduct) => getProductIssues(p).map((i) => i.key);
const detail = (p: IssueableProduct, key: ProductIssueKey) =>
  getProductIssues(p).find((i) => i.key === key)?.detail;

// ── clean products: no issues at all ────────────────────────────────────────
check("complete simple product is clean", keys(simple()), []);
check("complete variant product is clean", keys(variant()), []);
check("hasProductIssues agrees (false)", hasProductIssues(simple()), false);

// ── the requested one: missing cost ──────────────────────────────────────────
check("simple product with null cost", keys(simple({ cost: null })), ["missing-cost"]);
check(
  "variant product with one variant missing cost",
  keys(
    variant({
      variants: [
        { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
        { label: "Blue / L", price: 1200, cost: null, stock: 2, sku: "V-2" },
      ],
    })
  ),
  ["missing-cost"]
);
// cost 0 is a real value (free sample/gift) — must NOT be reported
check("cost of 0 is a real value, not an issue", keys(simple({ cost: 0 })), []);

// ── margin ───────────────────────────────────────────────────────────────────
check("cost above price", keys(simple({ cost: 1200 })), ["cost-over-price"]);
check("cost equal to price", keys(simple({ cost: 1000 })), ["cost-over-price"]);
check("cost below price is fine", keys(simple({ cost: 999 })), []);
// unpriced (price 0) can't be judged, so don't cry negative margin
check(
  "cost with unpriced variant is not cost-over-price",
  keys(variant({ variants: [{ label: "Red / S", price: 0, cost: 500, stock: 1, sku: "V-1" }] })),
  ["missing-price"]
);

// ── price ────────────────────────────────────────────────────────────────────
check("simple product with no price", keys(simple({ price: null })), ["missing-price"]);
check(
  "variant product with one unpriced variant",
  keys(
    variant({
      variants: [
        { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
        { label: "Blue / L", price: 0, cost: 400, stock: 2, sku: "V-2" },
      ],
    })
  ),
  ["missing-price"]
);

// ── stock: total vs per-variant ──────────────────────────────────────────────
check("simple product with zero stock", keys(simple({ stock: 0 })), ["out-of-stock"]);
check(
  "variant product whose variants sum to zero",
  keys(
    variant({
      stock: 0,
      variants: [
        { label: "Red / S", price: 1000, cost: 400, stock: 0, sku: "V-1" },
        { label: "Blue / L", price: 1200, cost: 500, stock: 0, sku: "V-2" },
      ],
    })
  ),
  ["out-of-stock"]
);

// sellable overall, but one option is dead → per-variant issue, naming it
const oneEmpty = variant({
  stock: 5,
  variants: [
    { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
    { label: "Blue / L", price: 1200, cost: 500, stock: 0, sku: "V-2" },
  ],
});
check("one empty variant out of two", keys(oneEmpty), ["variant-out-of-stock"]);
check("detail names the single empty variant", detail(oneEmpty, "variant-out-of-stock"), "Blue / L");

// several empty → counted, not a bare list
const twoEmpty = variant({
  stock: 5,
  variants: [
    { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
    { label: "Blue / L", price: 1200, cost: 500, stock: 0, sku: "V-2" },
    { label: "Gold / M", price: 1300, cost: 600, stock: 0, sku: "V-3" },
  ],
});
check("two empty variants", keys(twoEmpty), ["variant-out-of-stock"]);
check(
  "detail counts and names them",
  detail(twoEmpty, "variant-out-of-stock"),
  "2 variants: Blue / L, Gold / M"
);

// when the product is fully out of stock, the per-variant check must not pile on
const allEmpty = variant({
  stock: 0,
  variants: [
    { label: "Red / S", price: 1000, cost: 400, stock: 0, sku: "V-1" },
    { label: "Blue / L", price: 1200, cost: 500, stock: 0, sku: "V-2" },
  ],
});
check("fully out of stock is reported once", keys(allEmpty), ["out-of-stock"]);

// low stock is a normal state, not a defect — must not be reported
check("low stock is not an issue", keys(simple({ stock: 2 })), []);
// a simple product has no variants, so it can never trip the per-variant check
check("simple product never trips per-variant", keys(simple({ stock: 0 })), ["out-of-stock"]);

// ── catalog hygiene ──────────────────────────────────────────────────────────
check("no image", keys(simple({ image: null })), ["missing-image"]);
check("no category", keys(simple({ categoryId: "" })), ["missing-category"]);
check("no sku", keys(simple({ sku: null })), ["missing-sku"]);
check("blank sku", keys(simple({ sku: "   " })), ["missing-sku"]);
check(
  "variant with blank sku",
  keys(
    variant({
      variants: [
        { label: "Red / S", price: 1000, cost: 400, stock: 5, sku: "V-1" },
        { label: "Blue / L", price: 1200, cost: 500, stock: 1, sku: " " },
      ],
    })
  ),
  ["missing-sku"]
);

// ── several at once, in declaration order (badge order depends on it) ───────
check("multiple issues", keys(simple({ cost: null, image: null, categoryId: "" })), [
  "missing-cost",
  "missing-image",
  "missing-category",
]);

// Labels are user-facing (the report) and grouped by the filter, so keep them
// stable.
check("labels are stable", getProductIssues(simple({ cost: null })).map((i) => i.label), [
  "No cost",
]);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall product-issue checks passed");
