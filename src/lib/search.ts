import MiniSearch, { type Query } from "minisearch";
import type { Product } from "@/lib/types";

export interface ProductSuggestion {
  id: number;
  name: string;
  slug: string;
  price: number;
  salePrice: number | null;
  image: string | null;
  categoryName: string | null;
}

const PRIMARY_FIELDS = [
  "primaryTitle",
  "categoryName",
  "tags",
  "variantOptions",
  "parentCategoryName",
  "sku",
] as const;

const ALL_FIELDS = [
  ...PRIMARY_FIELDS,
  "secondaryTitle",
  "description",
] as const;

const FIELD_BOOST = {
  primaryTitle: 6,
  categoryName: 4,
  tags: 3,
  variantOptions: 2,
  sku: 2,
  parentCategoryName: 1.5,
  secondaryTitle: 0.4,
  description: 0.25,
};

// Asymmetric synonym expansion: generic category words expand to include common
// subtypes/spellings (e.g. "earrings" -> jhumka/stud/tops), while specific
// subtypes expand only within their own spelling variants so searching "jhumka"
// doesn't return every stud earring.
const SYNONYMS: Record<string, string[]> = {
  clasp: ["clasp", "clasps", "lock", "locks", "lobster", "hook", "hooks", "lockster", "locksters"],
  clasps: ["clasp", "clasps", "lock", "locks", "lobster", "hook", "hooks", "lockster", "locksters"],
  lock: ["clasp", "clasps", "lock", "locks", "lobster", "lockster", "locksters"],
  locks: ["clasp", "clasps", "lock", "locks", "lobster", "lockster", "locksters"],
  lockster: ["clasp", "clasps", "lock", "locks", "lobster", "hook", "hooks", "lockster", "locksters"],
  locksters: ["clasp", "clasps", "lock", "locks", "lobster", "hook", "hooks", "lockster", "locksters"],
  earring: ["earring", "earrings", "stud", "studs", "tops", "jhumka", "jhumke", "jhumki"],
  earrings: ["earring", "earrings", "stud", "studs", "tops", "jhumka", "jhumke", "jhumki"],
  jhumka: ["jhumka", "jhumke", "jhumki"],
  jhumke: ["jhumka", "jhumke", "jhumki"],
  jhumki: ["jhumka", "jhumke", "jhumki"],
  necklace: ["necklace", "necklaces", "choker", "chokar", "mala", "haar", "pendant", "locket"],
  necklaces: ["necklace", "necklaces", "choker", "chokar", "mala", "haar", "pendant", "locket"],
  choker: ["choker", "chokar"],
  chokar: ["choker", "chokar"],
  bangle: ["bangle", "bangles", "chooriyan"],
  bangles: ["bangle", "bangles", "chooriyan"],
  bracelet: ["bracelet", "bracelets"],
  bracelets: ["bracelet", "bracelets"],
  ring: ["ring", "rings"],
  rings: ["ring", "rings"],
  bead: ["bead", "beads"],
  beads: ["bead", "beads"],
  gold: ["gold", "golden"],
  golden: ["gold", "golden"],
  pearl: ["pearl", "pearls", "moti"],
  pearls: ["pearl", "pearls", "moti"],
  pin: ["pin", "pins", "brooch"],
  pins: ["pin", "pins", "brooch"],
};

const FOR_CRAFT_SUFFIX =
  /\bfor\s+(?:diy|jewelry|jewellery|craft|crafting|making|bracelet|necklace|earring|girls|women|kids)/i;

/**
 * Splits product titles at "... for DIY / jewelry / bracelet / necklace ..."
 * so compatibility phrases in bead/finding titles carry low weight and don't
 * outrank actual necklaces, bracelets, or earrings.
 */
function splitTitle(name: string): { primaryTitle: string; secondaryTitle: string } {
  const match = FOR_CRAFT_SUFFIX.exec(name);
  if (match && match.index >= 6) {
    const primaryTitle = name.slice(0, match.index).trim();
    if (primaryTitle.length >= 6) {
      return {
        primaryTitle,
        secondaryTitle: name.slice(match.index).trim(),
      };
    }
  }
  return { primaryTitle: name, secondaryTitle: "" };
}

function extractVariantOptions(product: Product): string {
  const values = new Set<string>();
  for (const cust of product.customizations) {
    for (const opt of cust.options) {
      if (opt.value) values.add(opt.value);
    }
  }
  for (const variant of product.variants) {
    for (const val of Object.values(variant.options)) {
      if (val) values.add(val);
    }
  }
  return Array.from(values).join(" ");
}

export function searchProducts(
  products: Product[],
  query: string,
  parentCategoryNameById?: Map<number, string>
): Product[] {
  const terms = query
    .toLowerCase()
    .trim()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

  if (terms.length === 0) return products;

  const miniSearch = new MiniSearch({
    idField: "id",
    fields: [...ALL_FIELDS],
    storeFields: ["id"],
  });

  const indexed = products.map((p) => {
    const { primaryTitle, secondaryTitle } = splitTitle(p.name);
    return {
      id: p.id,
      primaryTitle,
      secondaryTitle,
      categoryName: p.categoryName ?? "",
      parentCategoryName:
        p.category_id != null ? (parentCategoryNameById?.get(p.category_id) ?? "") : "",
      tags: p.tags?.join(" ") ?? "",
      variantOptions: extractVariantOptions(p),
      sku: p.sku ?? "",
      description: p.product_description ?? "",
    };
  });

  miniSearch.addAll(indexed);

  const searchOpts = {
    boost: FIELD_BOOST,
    fuzzy: (term: string) => (term.length > 4 ? 0.2 : false),
    prefix: true,
  };

  const andQuery: Query = {
    combineWith: "AND",
    queries: terms.map((term): Query => {
      const synonyms = SYNONYMS[term];
      if (!synonyms || synonyms.length <= 1) return term;
      return { combineWith: "OR", queries: synonyms };
    }),
  };

  // 1. Strict AND on primary catalog fields first so title/category/tags win.
  let results = miniSearch.search(andQuery, {
    ...searchOpts,
    fields: [...PRIMARY_FIELDS],
  });

  // 2. If primary matches are sparse (< 8), append any additional AND matches
  //    from secondary/description fields below the primary results.
  if (results.length < 8) {
    const fullAnd = miniSearch.search(andQuery, searchOpts);
    const seen = new Set(results.map((r) => r.id));
    for (const r of fullAnd) {
      if (!seen.has(r.id)) {
        results.push(r);
        seen.add(r.id);
      }
    }
  }

  // 3. Only if strict AND found nothing on a multi-word query, fall back to OR.
  if (results.length === 0 && terms.length > 1) {
    const orQuery: Query = {
      combineWith: "OR",
      queries: terms.flatMap((term) => SYNONYMS[term] ?? [term]),
    };
    results = miniSearch.search(orQuery, {
      ...searchOpts,
      fields: [...PRIMARY_FIELDS],
    });
    if (results.length === 0) {
      results = miniSearch.search(orQuery, searchOpts);
    }
  }

  // Preserve MiniSearch's BM25 relevance order rather than the input array order.
  const byId = new Map(products.map((p) => [p.id, p]));
  return results
    .map((r) => byId.get(r.id))
    .filter((p): p is Product => Boolean(p));
}
