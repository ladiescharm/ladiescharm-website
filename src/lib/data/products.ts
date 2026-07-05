import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { Product, ProductVariant, CustomizationOption } from "@/lib/types";

// ─── Exact DB row shapes (mirrors supabase_schema.sql) ──────────────────────

interface DbOptionValueImage {
  id: number;
  option_value_id: number;
  image_url: string;
  sort_order: number;
}

interface DbProductOptionValue {
  id: number;
  option_id: number;
  value: string;
  option_value_images: DbOptionValueImage[];
}

interface DbProductOption {
  id: number;
  product_id: number;
  name: string;
  has_images: boolean;
  product_option_values: DbProductOptionValue[];
}

interface DbProductImage {
  id: number;
  product_id: number;
  image_url: string;
  sort_order: number;
}

interface DbVariantOption {
  // join table: variant_options(variant_id, option_value_id)
  product_option_values: {
    option_id: number;
    value: string;
  };
}

interface DbProductVariant {
  id: number;
  product_id: number;
  price: number;
  special_price: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm';
  stock: number;
  sku: string;
  availability: boolean;
  variant_options: DbVariantOption[];
}

interface DbProduct {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  product_description: string | null;
  highlights: string | null;
  price: number | null;
  special_price: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm';
  dimensions_at_variant_level: boolean;
  stock: number | null;
  sku: string | null;
  is_featured: boolean;
  is_new: boolean;
  tags: string[] | null;
  categories: { slug: string } | null;
  product_images: DbProductImage[];
  product_variants: DbProductVariant[];
  product_options: DbProductOption[];
}

// ─── Select columns (exact, typed against the schema) ───────────────────────

const PRODUCT_SELECT = [
  "id",
  "name",
  "slug",
  "category_id",
  "product_description",
  "highlights",
  "price",
  "special_price",
  "weight",
  "length",
  "width",
  "height",
  "weight_unit",
  "dimension_unit",
  "dimensions_at_variant_level",
  "stock",
  "sku",
  "is_featured",
  "is_new",
  "tags",
  "categories ( slug )",
  "product_images ( id, product_id, image_url, sort_order )",
  "product_variants ( id, product_id, price, special_price, weight, length, width, height, weight_unit, dimension_unit, stock, sku, availability, variant_options ( product_option_values ( option_id, value ) ) )",
  "product_options ( id, product_id, name, has_images, product_option_values ( id, option_id, value, option_value_images ( id, option_value_id, image_url, sort_order ) ) )",
].join(", ");

// ─── Mapper: typed DB row → UI Product ──────────────────────────────────────

function mapProduct(row: DbProduct): Product {
  let minPrice = Infinity;
  let inStock = false;
  let totalStock = 0;
  let baseSku = "";

  const variants: ProductVariant[] = [];

  if (row.product_variants.length === 0) {
    const fallbackPrice = row.price ?? 0;
    const fallbackSpecialPrice = row.special_price ?? null;
    const fallbackStock = row.stock ?? 0;
    const fallbackSku = row.sku ?? "";

    minPrice = fallbackSpecialPrice ?? fallbackPrice;
    totalStock = fallbackStock;
    if (fallbackStock > 0) inStock = true;
    baseSku = fallbackSku;
  }

  for (const v of row.product_variants) {
    const effectivePrice = v.special_price ?? v.price;
    if (effectivePrice < minPrice) minPrice = effectivePrice;
    totalStock += v.stock;
    if (v.stock > 0 && v.availability) inStock = true;
    if (!baseSku) baseSku = v.sku;

    const optionsMap: Record<string, string> = {};
    for (const vo of v.variant_options) {
      const pov = vo.product_option_values;
      const optionRow = row.product_options.find((po) => po.id === pov.option_id);
      if (optionRow) {
        optionsMap[optionRow.name] = pov.value;
      }
    }

    variants.push({
      id: v.id,
      product_id: v.product_id,
      price: v.price,
      special_price: v.special_price,
      weight: v.weight,
      weight_unit: v.weight_unit,
      length: v.length,
      width: v.width,
      height: v.height,
      dimension_unit: v.dimension_unit,
      stock: v.stock,
      sku: v.sku,
      availability: v.availability,
      options: optionsMap,
    });
  }

  if (minPrice === Infinity) minPrice = 0;

  const images: string[] = (row.product_images ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((image) => image.image_url);
  const customizations: CustomizationOption[] = [];
  // Keyed by option VALUE (e.g. "Silver") — populated only for values that
  // actually have their own images. These are kept OUT of the base `images`
  // array; ProductClient appends them after the base gallery only once that
  // value is showing/selected, per the optionImages contract in types.ts.
  const optionImages: Record<string, string[]> = {};

  for (const opt of row.product_options) {
    const custOpt: CustomizationOption = {
      type: opt.name.toLowerCase() as CustomizationOption["type"],
      label: opt.name,
      isRequired: true,
      options: [],
    };

    for (const val of opt.product_option_values) {
      custOpt.options.push({ value: val.value, label: val.value });
      if (val.option_value_images && val.option_value_images.length > 0) {
        optionImages[val.value] = val.option_value_images
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((img) => img.image_url);
      }
    }
    customizations.push(custOpt);
  }

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    product_description: row.product_description,
    highlights: row.highlights,
    price: minPrice,
    special_price: row.special_price ?? null,
    // Weight/dimensions live on the product row when they're shared across
    // every variant. When dimensions_at_variant_level is true, look at each
    // entry in `variants` instead — these product-level values are null.
    weight: row.weight ?? null,
    weight_unit: row.weight_unit,
    length: row.length ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
    dimension_unit: row.dimension_unit,
    dimensions_at_variant_level: row.dimensions_at_variant_level,
    compareAtPrice: undefined,
    category_id: row.category_id,
    categorySlug: row.categories?.slug,
    images: Array.from(new Set(images)),
    optionImages: Object.keys(optionImages).length > 0 ? optionImages : undefined,
    is_featured: row.is_featured,
    is_new: row.is_new,
    inStock,
    stockQuantity: totalStock,
    sku: baseSku,
    tags: row.tags ?? [],
    customizations,
    variants,
  };
}

// ─── Helper: create a Supabase client per-request ───────────────────────────

async function getClient() {
  const cookieStore = await cookies();
  return createClient(cookieStore);
}

// ─── Public API ─────────────────────────────────────────────────────────────

export async function getAllProducts(): Promise<Product[]> {
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT);

  if (error) { console.error("getAllProducts:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getFeaturedProducts(): Promise<Product[]> {
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("is_featured", true);

  if (error) { console.error("getFeaturedProducts:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getNewArrivals(limit = 10): Promise<Product[]> {
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("is_new", true)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) { console.error("getNewArrivals:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("slug", slug)
    .single();

  if (error) { console.error("getProductBySlug:", error.message); return undefined; }
  return data ? mapProduct(data as unknown as DbProduct) : undefined;
}

export async function getProductsByCategory(categoryId: number): Promise<Product[]> {
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("category_id", categoryId);

  if (error) { console.error("getProductsByCategory:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getProductsByCategorySlug(slug: string): Promise<Product[]> {
  const supabase = await getClient();
  const { data: categoryData, error: categoryError } = await supabase
    .from("categories")
    .select("id")
    .eq("slug", slug)
    .single<{ id: number }>();

  if (categoryError || !categoryData) { return []; }
  return getProductsByCategory(categoryData.id);
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const supabase = await getClient();
  let query = supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .neq("id", product.id)
    .limit(limit);

  if (product.category_id !== null) {
    query = query.eq("category_id", product.category_id);
  }

  const { data, error } = await query;
  if (error) { console.error("getRelatedProducts:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}