/**
 * Emit a Meta Commerce Manager catalog CSV from Supabase, one row per variant,
 * ready to hand to Facebook. Catalog `id` is "<variant id>-<sku>" so it stays
 * unique even though 33 SKU values are shared across 98 variant rows.
 *
 * Run: `./node_modules/.bin/jiti scripts/fill-product-catalog.ts`
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  TAXONOMY,
  TAXONOMY_FALLBACK,
  type Category,
  breadcrumb,
  buildMetaItem,
  firstImage,
  taxonomyFor,
  variantOptionLabels,
} from "../src/lib/meta-catalog";

const OUT_PATH = "scripts/whatsapp_catalog/catalog_product.csv";

/** Character limits Meta enforces on these columns. */
const LIMITS: Record<string, number> = {
  id: 100,
  title: 200,
  description: 9999,
  brand: 100,
  item_group_id: 100,
  internal_label: 110,
};

/** Columns Meta rejects the whole upload for when empty. */
const REQUIRED = [
  "id",
  "title",
  "description",
  "availability",
  "condition",
  "link",
  "image_link",
  "brand",
];


/** Both taxonomies sit in the repo root. Assert every path we emit really exists
 * in them, so a typo fails here instead of as a rejected row in Meta's importer.
 */
function assertTaxonomies(): void {
  const google = new Set(
    readFileSync("scripts/whatsapp_catalog/taxonomy-with-ids.en-US.txt", "utf8")
      .split("\n")
      .map((line) => line.match(/^\d+ - (.+)$/)?.[1]?.trim())
      .filter((v): v is string => Boolean(v))
  );
  const facebook = new Set(
    readFileSync("scripts/whatsapp_catalog/fb_product_categories_en_GB.csv", "utf8")
      .replace(/^﻿/, "")
      .split("\n")
      .slice(1)
      .map((line) => line.slice(line.indexOf(",") + 1).trim().replace(/^"|"$/g, ""))
      .filter(Boolean)
  );
  const bad = [...Object.values(TAXONOMY), TAXONOMY_FALLBACK].filter(
    (p) => !google.has(p.google) || !facebook.has(p.facebook)
  );
  if (bad.length) {
    console.error("Not in the official taxonomy files:\n" + JSON.stringify(bad, null, 2));
    process.exit(1);
  }
}

/** Meta catalog columns, in the order Facebook's importer expects. */
const HEADER = [
  "id",
  "title",
  "description",
  "availability",
  "condition",
  "link",
  "image_link",
  "brand",
  "price",
  "google_product_category",
  "fb_product_category",
  "internal_label",
  "quantity_to_sell_on_facebook",
  "sale_price",
  "sale_price_effective_date",
  "item_group_id",
  "gender",
  "color",
  "size",
  "age_group",
  "material",
  "pattern",
  "shipping",
  "shipping_weight",
  "offer_disclaimer",
  "offer_disclaimer_url",
  "video[0].url",
  "video[0].tag[0]",
  "gtin",
  "product_tags[0]",
  "product_tags[1]",
  "style[0]",
  "gemstone[0]",
  "gemstone[1]",
  "gemstone_clarity",
  "gemstone_color",
  "gemstone_creation_method",
  "gemstone_cut",
  "gemstone_treatment[0]",
  "gemstone_treatment[1]",
  "gemstone_height",
  "gemstone_length",
  "gemstone_width",
  "gemstone_weight",
  "total_gemstone_weight",
  "plating_material",
  "metal_stamp_or_purity",
  "size_system",
  "occasion[0]",
  "additional_features[0]",
  "additional_features[1]",
  "standard_features[0]",
  "chain_length",
  "jewelry_setting_style",
  "inscription[0]",
  "clasp_type",
  "earring_back_finding",
];

type Product = {
  id: number;
  name: string;
  slug: string;
  price: number | null;
  product_description: string | null;
  category_id: number | null;
  length: number | null;
  dimension_unit: string | null;
};
type Variant = {
  id: number;
  product_id: number;
  sku: string | null;
  price: number | null;
  stock: number | null;
  weight: number | null;
  weight_unit: string | null;
};
type ImageRow = { image_url: string; sort_order: number };

function env(key: string): string | undefined {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const [k, ...rest] = line.split("=");
    if (k === key) return rest.join("=").trim();
  }
}

const url = env("NEXT_PUBLIC_SUPABASE_URL");
const key = env("SUPABASE_SECRET_KEY");
const appUrl = env("NEXT_PUBLIC_APP_URL");
if (!url || !key || !appUrl) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY / NEXT_PUBLIC_APP_URL");
  process.exit(1);
}
const sb = createClient(url, key);

function unwrap<T>(result: { data: unknown; error: { message: string } | null }, label: string): T[] {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return (result.data ?? []) as T[];
}

const PAGE = 1000;

/**
 * This project's db-max-rows caps every response at 1000 rows and overrides an
 * explicit Range header, so page until a short page comes back. Ordering by the
 * primary key keeps page boundaries from dropping or repeating rows.
 */
async function fetchAll<T>(table: string, columns: string, order = "id"): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = unwrap<T>(
      await sb.from(table).select(columns).order(order).range(from, from + PAGE - 1),
      `${table} @${from}`
    );
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function main() {
  assertTaxonomies();
  const [
    allProducts,
    categories,
    variants,
    options,
    optionValues,
    variantOptions,
    variantImages,
    productImages,
  ] = await Promise.all([
    fetchAll<Product & { hidden: boolean }>(
      "products",
      "id,name,slug,price,product_description,category_id,length,dimension_unit,hidden"
    ),
    fetchAll<Category>("categories", "id,name,parent_id"),
    fetchAll<Variant>("product_variants", "id,product_id,sku,price,stock,weight,weight_unit"),
    fetchAll<{ id: number; name: string }>("product_options", "id,name"),
    fetchAll<{ id: number; option_id: number; value: string }>(
      "product_option_values",
      "id,option_id,value"
    ),
    fetchAll<{ variant_id: number; option_value_id: number }>(
      "variant_options",
      "variant_id,option_value_id",
      "variant_id,option_value_id"
    ),
    fetchAll<ImageRow & { variant_id: number }>("variant_images", "variant_id,image_url,sort_order"),
    fetchAll<ImageRow & { product_id: number }>("product_images", "product_id,image_url,sort_order"),
  ]);

  const products = allProducts.filter((p) => !p.hidden);

  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const productById = new Map(products.map((p) => [p.id, p]));
  // variant_id -> distinct option values as "Name|value", so colour/size split out.
  const optsByVariant = variantOptionLabels(variantOptions, optionValues, options);

  const variantImageById = firstImage(variantImages, (r) => r.variant_id);
  const productImageById = firstImage(productImages, (r) => r.product_id);

  const rows: string[] = [];
  const ids = new Set<string>();
  const violations: string[] = [];
  let outOfStock = 0;
  let missingImage = 0;
  let missingPrice = 0;
  /** Categories that fell back to the broad node, so new ones stay visible. */
  const unmapped = new Set<string>();

  for (const variant of variants) {
    const product = productById.get(variant.product_id);
    // Hidden products have no public page to link to, so they cannot go in the feed.
    if (!product?.slug) continue;

    const opts = optsByVariant.get(variant.id) ?? [];
    const values = opts.map((o) => o.slice(o.indexOf("|") + 1));
    const named = (name: string) =>
      opts.filter((o) => o.startsWith(`${name}|`)).map((o) => o.slice(name.length + 1));

    const price = variant.price ?? product.price;
    const stock = variant.stock ?? 0;
    const id = `${variant.id}-${variant.sku?.trim() || "variant"}`;
    const image = variantImageById.get(variant.id) ?? productImageById.get(product.id) ?? "";

    ids.add(id);
    if (stock <= 0) outOfStock++;
    if (!image) missingImage++;
    if (price === null) missingPrice++;

    const categoryName =
      product.category_id === null ? "" : categoryById.get(product.category_id)?.name ?? "";
    if (categoryName && !TAXONOMY[categoryName]) unmapped.add(categoryName);

    const item = buildMetaItem({
      id,
      // 146 of 239 slugs exceed Meta's 100-char group limit, so group by product id.
      groupId: String(product.id),
      name: product.name,
      variantSuffix: values.length ? ` - ${values.join(" / ")}` : "",
      description: product.product_description ?? "",
      link: `${appUrl}/product/${product.slug}`,
      imageLink: image,
      price,
      stock,
      taxonomy: taxonomyFor(categoryName),
      categoryPath: breadcrumb(categoryById, product.category_id),
      length: product.length,
      lengthUnit: product.dimension_unit,
      color: named("Color").join(" "),
      size: named("Size").join(" "),
      shippingWeight:
        variant.weight === null ? "" : `${variant.weight} ${variant.weight_unit ?? "kg"}`,
    });
    rows.push(HEADER.map((column) => csvCell(item[column])).join(","));

    for (const column of REQUIRED) {
      if (item[column] === "") violations.push(`${id}: ${column} is empty`);
    }
    for (const [column, limit] of Object.entries(LIMITS)) {
      const len = String(item[column] ?? "").length;
      if (len > limit) violations.push(`${id}: ${column} is ${len} chars (max ${limit})`);
    }
  }

  if (ids.size !== rows.length) {
    console.error(`Duplicate catalog ids: ${rows.length} rows but ${ids.size} unique ids`);
    process.exit(1);
  }
  if (violations.length) {
    console.error(`Meta would reject this upload:\n  ${violations.slice(0, 20).join("\n  ")}`);
    process.exit(1);
  }

  writeFileSync(OUT_PATH, `${HEADER.join(",")}\n${rows.join("\n")}\n`);

  console.log(
    `${rows.length} variant rows for ${products.length} products -> ${OUT_PATH}\n` +
      `unique ids: ${ids.size}, out of stock: ${outOfStock}, ` +
      `missing image: ${missingImage}, missing price: ${missingPrice}`
  );
  if (unmapped.size) {
    console.log(`\n${unmapped.size} categories used the fallback node:\n  ${[...unmapped].join("\n  ")}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
