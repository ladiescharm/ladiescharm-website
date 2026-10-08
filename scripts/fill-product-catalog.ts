/**
 * Emit a Meta Commerce Manager catalog CSV from Supabase, one row per product
 * (all variants collapsed into it), ready to hand to Facebook. Catalog `id` is
 * "<product id>-<nudge>" so each product appears exactly once.
 *
 * Run: `./node_modules/.bin/jiti scripts/fill-product-catalog.ts`
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  type Category,
  buildMetaItem,
  catalogItemId,
  firstImage,
  mainCategory,
} from "../src/lib/meta-catalog";

const OUT_PATH = "scripts/whatsapp_catalog/catalog_product.csv";

/** Character limits Meta enforces on these columns. */
const LIMITS: Record<string, number> = {
  id: 100,
  title: 200,
  description: 9999,
  brand: 100,
  product_type: 750,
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
  "product_type",
  "quantity_to_sell_on_facebook",
  "sale_price",
  "sale_price_effective_date",
  "gender",
  "age_group",
  "material",
  "pattern",
  "shipping",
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
};
type Variant = {
  product_id: number;
  price: number | null;
  stock: number | null;
};
type ImageRow = { product_id: number; image_url: string; sort_order: number };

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
  const [allProducts, categories, variants, productImages] = await Promise.all([
    fetchAll<Product & { hidden: boolean }>(
      "products",
      "id,name,slug,price,product_description,category_id,hidden"
    ),
    fetchAll<Category>("categories", "id,name,parent_id"),
    fetchAll<Variant>("product_variants", "product_id,price,stock"),
    fetchAll<ImageRow>("product_images", "product_id,image_url,sort_order"),
  ]);

  const products = allProducts.filter((p) => !p.hidden);
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  // One row per product: price collapses to the cheapest variant, stock to the
  // total. Products carrying no variant fall back to products.price.
  const priceByProduct = new Map<number, number>();
  const stockByProduct = new Map<number, number>();
  for (const variant of variants) {
    if (variant.price !== null) {
      const held = priceByProduct.get(variant.product_id);
      priceByProduct.set(
        variant.product_id,
        held === undefined ? variant.price : Math.min(held, variant.price)
      );
    }
    stockByProduct.set(
      variant.product_id,
      (stockByProduct.get(variant.product_id) ?? 0) + (variant.stock ?? 0)
    );
  }

  const imageByProduct = firstImage(productImages, (r) => r.product_id);

  const rows: string[] = [];
  const ids = new Set<string>();
  const violations: string[] = [];
  let noStock = 0;
  let missingImage = 0;
  let missingPrice = 0;

  for (const product of products) {
    if (!product.slug) continue;

    const price = priceByProduct.get(product.id) ?? product.price;
    const stock = stockByProduct.get(product.id) ?? 0;
    const id = catalogItemId(product.id);
    const image = imageByProduct.get(product.id) ?? "";

    ids.add(id);
    if (stock <= 0) noStock++;
    if (!image) missingImage++;
    if (price === null) missingPrice++;

    const item = buildMetaItem({
      id,
      name: product.name,
      description: product.product_description ?? "",
      link: `${appUrl}/product/${product.slug}`,
      imageLink: image,
      price,
      stock,
      mainCategory: mainCategory(categoryById, product.category_id),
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
    `${rows.length} product rows (of ${products.length} visible) -> ${OUT_PATH}\n` +
      `unique ids: ${ids.size}, sold out but marked in stock: ${noStock}, ` +
      `missing image: ${missingImage}, missing price: ${missingPrice}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
