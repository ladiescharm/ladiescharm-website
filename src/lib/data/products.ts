import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { cookies } from "next/headers";
import { Product, ProductVariant, CustomizationOption } from "@/lib/types";
import { NEW_ARRIVAL_WINDOW_MS } from "../utils";
import { imageTagsFromRows } from "@/lib/variant-tags";
import type { HeroSlideConfig, HeroSlideKind } from "@/lib/hero-slides";

// ─── Exact DB row shapes (mirrors supabase_schema.sql) ──────────────────────

interface DbVariantImage {
  id: number;
  variant_id: number;
  image_url: string;
  sort_order: number;
  tag_x: number | null;
  tag_y: number | null;
}

interface DbProductOptionValue {
  id: number;
  option_id: number;
  value: string;
  hex: string | null;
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
  cost: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm' | 'in';
  stock: number;
  sku: string;
  variant_options: DbVariantOption[];
  variant_images: DbVariantImage[];
}

export interface DbProduct {
  id: number;
  created_at: string;
  name: string;
  slug: string;
  daraz_id: number | null;
  whatsapp_pushed_at: string | null;
  category_id: number | null;
  product_description: string | null;
  highlights: string | null;
  price: number | null;
  cost: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm' | 'in';
  dimensions_at_variant_level: boolean;
  stock: number | null;
  sku: string | null;
  hidden: boolean;
  sales_count: number | null;
  daraz_sales_count: number | null;
  physical_sales_count: number | null;
  tags: string[] | null;
  categories: { name: string; slug: string } | null;
  product_images: DbProductImage[];
  product_variants: DbProductVariant[];
  product_options: DbProductOption[];
}

// ─── Select columns (exact, typed against the schema) ───────────────────────

export const PRODUCT_SELECT = [
  "id",
  "created_at",
  "name",
  "slug",
  "daraz_id",
  "whatsapp_pushed_at",
  "category_id",
  "product_description",
  "highlights",
  "price",
  "cost",
  "weight",
  "length",
  "width",
  "height",
  "weight_unit",
  "dimension_unit",
  "dimensions_at_variant_level",
  "stock",
  "sku",
  "hidden",
  "sales_count",
  "daraz_sales_count",
  "physical_sales_count",
  "tags",
  "categories ( name, slug )",
  "product_images ( id, product_id, image_url, sort_order )",
  "product_variants ( id, product_id, price, cost, weight, length, width, height, weight_unit, dimension_unit, stock, sku, variant_options ( product_option_values ( option_id, value ) ), variant_images ( id, variant_id, image_url, sort_order, tag_x, tag_y ) )",
  "product_options ( id, product_id, name, has_images, product_option_values ( id, option_id, value, hex ) )",
].join(", ");

// ─── Mapper: typed DB row → UI Product ──────────────────────────────────────

export function mapProduct(row: DbProduct): Product {
  let minPrice = Infinity;
  let inStock = false;
  let totalStock = 0;
  let baseSku = "";

  const variants: ProductVariant[] = [];

  if (row.product_variants.length === 0) {
    // A 0 (or negative) DB price means "unpriced" — normalize to null. Cost is
    // intentionally excluded: a free/cost-0 item is a real value.
    const fallbackPrice = row.price != null && row.price > 0 ? row.price : null;
    const fallbackStock = row.stock ?? 0;
    const fallbackSku = row.sku ?? "";

    minPrice = fallbackPrice ?? 0;
    totalStock = fallbackStock;
    if (fallbackStock > 0) inStock = true;
    baseSku = fallbackSku;
  }

  for (const v of row.product_variants) {
    const vPrice = v.price != null && v.price > 0 ? v.price : null;
    if (vPrice !== null && vPrice < minPrice) {
      minPrice = vPrice;
    }
    totalStock += v.stock;
    if (v.stock > 0) inStock = true;
    if (!baseSku) baseSku = v.sku;

    const optionsMap: Record<string, string> = {};
    for (const vo of v.variant_options) {
      const pov = vo.product_option_values;
      const optionRow = row.product_options.find((po) => po.id === pov.option_id);
      if (optionRow) {
        optionsMap[optionRow.name] = pov.value;
      }
    }

    const variantImages = (v.variant_images ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order);

    variants.push({
      id: v.id,
      product_id: v.product_id,
      price: v.price,
      cost: v.cost,
      weight: v.weight,
      weight_unit: v.weight_unit,
      length: v.length,
      width: v.width,
      height: v.height,
      dimension_unit: v.dimension_unit,
      stock: v.stock,
      sku: v.sku,
      options: optionsMap,
      images: variantImages.map((img) => img.image_url),
      imageTags: imageTagsFromRows(variantImages),
    });
  }

  if (minPrice === Infinity) minPrice = 0;

  const images: string[] = (row.product_images ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((image) => image.image_url);
  const customizations: CustomizationOption[] = [];

  for (const opt of row.product_options) {
    const custOpt: CustomizationOption = {
      type: opt.name.toLowerCase() as CustomizationOption["type"],
      label: opt.name,
      isRequired: true,
      hasImages: opt.has_images,
      options: [],
    };

    for (const val of opt.product_option_values) {
      custOpt.options.push({
        value: val.value,
        label: val.value,
        ...(val.hex ? { hex: val.hex } : {}),
      });
    }
    customizations.push(custOpt);
  }

  return {
    id: row.id,
    created_at: row.created_at,
    name: row.name,
    slug: row.slug,
    product_description: row.product_description,
    highlights: row.highlights,
    price: minPrice,
    cost: row.cost ?? null,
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
    daraz_id: row.daraz_id,
    whatsapp_pushed_at: row.whatsapp_pushed_at,
    category_id: row.category_id,
    categorySlug: row.categories?.slug,
    categoryName: row.categories?.name,
    images: Array.from(new Set(images)),
    hidden: row.hidden,
    inStock,
    stockQuantity: totalStock,
    sku: baseSku,
    tags: row.tags ?? [],
    physicalSalesCount: row.physical_sales_count ?? 0,
    salesCount: (row.sales_count ?? 0) + (row.daraz_sales_count ?? 0) + (row.physical_sales_count ?? 0),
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
    .select(PRODUCT_SELECT)
    .eq("hidden", false);

  if (error) { console.error("getAllProducts:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getAllProductSlugsForSitemap(): Promise<
  { slug: string; created_at: string }[]
> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("products")
    .select("slug, created_at")
    .eq("hidden", false)
    .not("slug", "is", null);

  if (error) {
    console.error("getAllProductSlugsForSitemap:", error.message);
    return [];
  }
  return (data ?? []).filter((r): r is { slug: string; created_at: string } =>
    Boolean(r.slug)
  );
}

export async function getProductsByIds(ids: number[]): Promise<Product[]> {
  if (!ids.length) return [];
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("hidden", false)
    .in("id", ids);

  if (error) { console.error("getProductsByIds:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}


export async function getFeaturedProducts(limit = 8): Promise<Product[]> {
  const supabase = await getClient();

  // Rank by the TOTAL sold (web + daraz + physical), not the raw sales_count
  // column — otherwise boosted/Daraz popularity never surfaces here.
  const { data: counts, error: countErr } = await supabase
    .from("products")
    .select("id, sales_count, daraz_sales_count, physical_sales_count")
    .eq("hidden", false);

  if (countErr) { console.error("getFeaturedProducts:", countErr.message); return []; }

  const ranked = (counts ?? [])
    .map((r) => ({ id: r.id, total: (r.sales_count ?? 0) + (r.daraz_sales_count ?? 0) + (r.physical_sales_count ?? 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
    .map((r) => r.id);

  if (ranked.length === 0) return [];

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .in("id", ranked);

  if (error) { console.error("getFeaturedProducts:", error.message); return []; }
  const byId = new Map((data as unknown as DbProduct[]).map((r) => [r.id, mapProduct(r)]));
  return ranked.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
}

export async function getNewArrivals(
  limit = 20,
  fallbackLimit = 8
): Promise<Product[]> {
  const newCutoff = new Date(Date.now() - NEW_ARRIVAL_WINDOW_MS).toISOString();
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("hidden", false)
    .gte("created_at", newCutoff)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getNewArrivals:", error.message);
    return [];
  }
  if (data && data.length > 0) {
    return (data as unknown as DbProduct[]).map(mapProduct);
  }

  const { data: fallbackData, error: fallbackError } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("hidden", false)
    .order("created_at", { ascending: false })
    .limit(fallbackLimit);

  if (fallbackError) {
    console.error("getNewArrivals fallback:", fallbackError.message);
    return [];
  }
  return ((fallbackData ?? []) as unknown as DbProduct[]).map(mapProduct);
}

export const getProductBySlug = cache(
  async (slug: string): Promise<Product | undefined> => {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_SELECT)
      .eq("hidden", false)
      .eq("slug", slug)
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("getProductBySlug:", error.message);
      return undefined;
    }
    return data ? mapProduct(data as unknown as DbProduct) : undefined;
  }
);

export async function getProductsByCategory(categoryId: number | number[]): Promise<Product[]> {
  const ids = Array.isArray(categoryId) ? categoryId : [categoryId];
  if (!ids.length) return [];
  const supabase = await getClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("hidden", false)
    .in("category_id", ids);

  if (error) { console.error("getProductsByCategory:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const supabase = await getClient();
  let query = supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("hidden", false)
    .neq("id", product.id)
    .limit(limit);

  if (product.category_id !== null) {
    query = query.eq("category_id", product.category_id);
  }

  const { data, error } = await query;
  if (error) { console.error("getRelatedProducts:", error.message); return []; }
  return (data as unknown as DbProduct[]).map(mapProduct);
}

/** Batch sales count for product IDs (delivered order_items). */
export async function getSalesCounts(productIds: number[]): Promise<Map<number, number>> {
  if (productIds.length === 0) return new Map();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("products")
    .select("id, sales_count, daraz_sales_count, physical_sales_count")
    .in("id", productIds);

  if (error || !data) return new Map();

  const counts = new Map<number, number>();
  for (const row of data) {
    counts.set(row.id, (row.sales_count ?? 0) + (row.daraz_sales_count ?? 0) + (row.physical_sales_count ?? 0));
  }
  return counts;
}

export interface ResolvedHeroSlide {
  id: string;
  eyebrow: string;
  headingLine1: string;
  headingLine2: string;
  ctaLabel: string;
  ctaHref: string;
  mainImage: string;
  mainAlt: string;
  mainProductSlug: string;
  mainProductName: string;
  mainProductPrice: number;
  detailImage: string;
  detailAlt: string;
  detailProductSlug: string;
  detailProductName: string;
  detailProductPrice: number;
  kind: HeroSlideKind;
}

export async function resolveHeroSlides(
  configs: HeroSlideConfig[],
  fallbackProducts: Product[] = []
): Promise<ResolvedHeroSlide[]> {
  const activeConfigs = configs.filter((c) => c.enabled);
  if (activeConfigs.length === 0) return [];

  const slugs = Array.from(
    new Set(
      activeConfigs.flatMap((c) => [c.mainProductSlug, c.detailProductSlug]).filter(Boolean)
    )
  );

  const bySlug = new Map<
    string,
    { slug: string; name: string; price: number; images: string[] }
  >();
  if (slugs.length > 0) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from("products")
      .select("slug, name, price, product_variants ( price ), product_images ( image_url, sort_order )")
      .eq("hidden", false)
      .in("slug", slugs);

    if (error) {
      console.error("resolveHeroSlides:", error.message);
    }

    for (const row of (data ?? []) as Array<{
      slug: string;
      name: string;
      price: number | null;
      product_variants: Array<{ price: number | null }> | null;
      product_images: Array<{ image_url: string; sort_order: number }> | null;
    }>) {
      const images = (row.product_images ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((img) => img.image_url)
        .filter(Boolean);
      if (images.length > 0) {
        let minVariantPrice = Infinity;
        for (const v of row.product_variants ?? []) {
          if (v.price != null && v.price > 0 && v.price < minVariantPrice) {
            minVariantPrice = v.price;
          }
        }
        const effectivePrice =
          minVariantPrice !== Infinity ? minVariantPrice : (row.price ?? 0);
        bySlug.set(row.slug, {
          slug: row.slug,
          name: row.name,
          price: effectivePrice,
          images,
        });
      }
    }
  }

  const fallbackWithImages = fallbackProducts.filter((p) => p.images.length > 0);
  let fallbackCursor = 0;
  const nextFallback = (): {
    image: string;
    alt: string;
    slug: string;
    name: string;
    price: number;
  } => {
    if (fallbackWithImages.length === 0) {
      return { image: "", alt: "Jewelry piece", slug: "", name: "", price: 0 };
    }
    const prod = fallbackWithImages[fallbackCursor % fallbackWithImages.length];
    const imgIdx =
      Math.floor(fallbackCursor / fallbackWithImages.length) % prod.images.length;
    fallbackCursor++;
    return {
      image: prod.images[imgIdx] ?? prod.images[0] ?? "",
      alt: prod.name,
      slug: prod.slug,
      name: prod.name,
      price: prod.price,
    };
  };

  const resolved: ResolvedHeroSlide[] = [];
  for (const cfg of activeConfigs) {
    const mainProd = bySlug.get(cfg.mainProductSlug);
    const detailProd = bySlug.get(cfg.detailProductSlug);

    let mainImage = mainProd?.images[cfg.mainImageIndex] ?? mainProd?.images[0] ?? "";
    let mainAlt = mainProd?.name ?? "";
    let mainProductSlug = mainProd?.slug ?? "";
    let mainProductName = mainProd?.name ?? "";
    let mainProductPrice = mainProd?.price ?? 0;
    if (!mainImage) {
      const fb = nextFallback();
      mainImage = fb.image;
      mainAlt = fb.alt;
      mainProductSlug = fb.slug;
      mainProductName = fb.name;
      mainProductPrice = fb.price;
    }
    if (!mainImage) continue;

    let detailImage =
      detailProd?.images[cfg.detailImageIndex] ?? detailProd?.images[0] ?? "";
    let detailAlt = detailProd?.name ?? "";
    let detailProductSlug = detailProd?.slug ?? "";
    let detailProductName = detailProd?.name ?? "";
    let detailProductPrice = detailProd?.price ?? 0;
    if (!detailImage) {
      const fb = nextFallback();
      if (fb.image) {
        detailImage = fb.image;
        detailAlt = fb.alt;
        detailProductSlug = fb.slug;
        detailProductName = fb.name;
        detailProductPrice = fb.price;
      } else {
        detailImage = mainImage;
        detailAlt = mainAlt;
        detailProductSlug = mainProductSlug;
        detailProductName = mainProductName;
        detailProductPrice = mainProductPrice;
      }
    }

    resolved.push({
      id: cfg.id,
      eyebrow: cfg.eyebrow,
      headingLine1: cfg.headingLine1,
      headingLine2: cfg.headingLine2,
      ctaLabel: cfg.ctaLabel,
      ctaHref: cfg.ctaHref,
      mainImage,
      mainAlt,
      mainProductSlug,
      mainProductName,
      mainProductPrice,
      detailImage,
      detailAlt,
      detailProductSlug,
      detailProductName,
      detailProductPrice,
      kind: cfg.kind ?? "standard",
    });
  }

  return resolved;
}