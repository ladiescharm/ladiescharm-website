import type { DimensionUnit, WeightUnit } from "@/lib/types";
import type { OptionInput } from "../../actions";
import type { ExistingProductData } from "../../ProductFormShared";
import { imageTagsFromRows } from "@/lib/variant-tags";

// Loose shape matching the nested select() in getAdminProductForEdit — kept
// intentionally permissive (any-ish) since Supabase's generated types for
// deep nested joins are unwieldy and this function's only job is a one-time
// reshape at the edit-page boundary.
export interface RawProductRow {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  product_description: string | null;
  highlights: string | null;
  tags: string[] | null;
  hidden: boolean;
  daraz_id: number | null;
  whatsapp_pushed_at: string | null;
  price: number;
  cost: number | null;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  stock: number;
  sku: string | null;
  physical_sales_count: number | null;
  weight_unit: WeightUnit;
  dimension_unit: DimensionUnit;
  dimensions_at_variant_level: boolean;
  product_images: { image_url: string; sort_order: number }[];
  product_options: {
    id: number;
    name: string;
    has_images: boolean;
    product_option_values: {
      id: number;
      value: string;
      hex: string | null;
    }[];
  }[];
  product_variants: {
    id: number;
    price: number;
    cost: number | null;
    weight: number | null;
    length: number | null;
    width: number | null;
    height: number | null;
    stock: number;
    sku: string | null;
    weight_unit: WeightUnit;
    dimension_unit: DimensionUnit;
    variant_options: {
      product_option_values: {
        value: string;
        product_options: { name: string } | { name: string }[] | null;
      } | null;
    }[];
    variant_images: { image_url: string; sort_order: number; tag_x: number | null; tag_y: number | null }[];
  }[];
}

// Supabase's nested-relation typing sometimes returns a to-one relation as
// an array of length 1 instead of a bare object, depending on how the FK is
// declared. Normalize both shapes here rather than fighting the generated
// types at every call site.
function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function normalizeProductForEdit(row: RawProductRow): ExistingProductData {
  const options: OptionInput[] = (row.product_options ?? []).map(opt => ({
    name: opt.name,
    hasImages: opt.has_images,
    values: (opt.product_option_values ?? []).map(val => ({
      value: val.value,
      hex: val.hex,
    })),
  }));

  // Which option groups actually carry images — used below to build the
  // per-combination image map keyed the same way ProductFormShared derives
  // it (only the has_images groups, e.g. Color + Design, ignoring Size).
  const imageOptionNames = options.filter(o => o.hasImages && o.name).map(o => o.name);

  const variantDataMap: ExistingProductData["variantDataMap"] = {};
  const variantImagesMap: ExistingProductData["variantImagesMap"] = {};
  const variantTagMap: ExistingProductData["variantTagMap"] = {};
  for (const variant of row.product_variants ?? []) {
    // Variant keys must be serialized in the SAME property order the form's
    // combos come in (row.product_options order). variant_options come back in
    // their own id order, which can differ from the option layout, and
    // JSON.stringify is key-order-sensitive — a mismatch sends every
    // variantDataMap[k] lookup to {} and the table renders empty.
    const combo: Record<string, string> = {};
    for (const opt of row.product_options ?? []) {
      if (!opt.name) continue;
      const match = (variant.variant_options ?? []).find(vo => {
        const parent = vo.product_option_values?.product_options;
        return parent && unwrapOne(parent)?.name === opt.name;
      });
      const value = match?.product_option_values?.value;
      if (value != null) combo[opt.name] = value;
    }

    const comboKey = JSON.stringify(combo);
    // 0/negative DB prices read as "unpriced" → leave as undefined so the form
    // shows empty and the next save writes null, never a literal 0.
    variantDataMap[comboKey] = {
      id: variant.id,
      price: variant.price > 0 ? variant.price : undefined,
      cost: variant.cost ?? undefined,
      weight: variant.weight ?? undefined,
      length: variant.length ?? undefined,
      width: variant.width ?? undefined,
      height: variant.height ?? undefined,
      stock: variant.stock,
      sku: variant.sku ?? "",
    };

    let imageComboKey: string | undefined;
    if (imageOptionNames.length > 0) {
      const imageCombo: Record<string, string> = {};
      imageOptionNames.forEach(name => {
        if (combo[name] !== undefined) imageCombo[name] = combo[name];
      });
      imageComboKey = JSON.stringify(imageCombo);
      const images = (variant.variant_images ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(img => img.image_url);
      // Every sibling sharing this sub-combo was written with the same list
      // by the save path, so the first one encountered is representative.
      if (images.length > 0 && !variantImagesMap[imageComboKey]) {
        variantImagesMap[imageComboKey] = images;
      }
    }

    // Differentiation tags live on this variant's own DB row. When image
    // option groups exist they're keyed by the image sub-combo — every
    // variant sharing the same has_images values views the same photo, so the
    // tag is the sub-combo's, not the full variant combo's.
    const tags = imageTagsFromRows(variant.variant_images ?? []);
    if (tags) variantTagMap[imageComboKey ?? comboKey] = tags;
  }

  // Single-variant products (no real option combinations) store price, stock
  // and SKU on the product row; the form's "default values" section reads them
  // from productDefaults rather than variantDataMap in that case. Shared
  // weight/dimensions are always product-level (variant values stay on the
  // variant rows only when dimensions_at_variant_level is true), so those are
  // seeded for every product so the product-level inputs round-trip saved
  // values instead of showing empty and wiping them on the next save.
  const hasRealOptions = options.some(o => o.name && o.values.some(v => v.value));
  const productDefaults = hasRealOptions
    ? {
        weight: row.weight ?? undefined,
        length: row.length ?? undefined,
        width: row.width ?? undefined,
        height: row.height ?? undefined,
      }
    : {
        price: row.price > 0 ? row.price : undefined,
        cost: row.cost ?? undefined,
        weight: row.weight ?? undefined,
        length: row.length ?? undefined,
        width: row.width ?? undefined,
        height: row.height ?? undefined,
        stock: row.stock,
        sku: row.sku ?? "",
      };

  return {
    productId: row.id,
    name: row.name,
    slug: row.slug,
    categoryId: row.category_id != null ? String(row.category_id) : "",
    productDescription: row.product_description ?? "",
    highlights: row.highlights ?? "",
    tags: (row.tags ?? []).join(", "),
    isHidden: row.hidden,
    daraz_id: row.daraz_id,
    whatsapp_pushed_at: row.whatsapp_pushed_at,
    productImages: (row.product_images ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(img => img.image_url),
    options,
    variantDataMap,
    variantImagesMap,
    variantTagMap,
    productDefaults,
    physicalSaleCount: row.physical_sales_count ?? 0,
    weightUnit: row.weight_unit ?? "kg",
    dimensionUnit: row.dimension_unit ?? "cm",
    dimensionsAtVariantLevel: row.dimensions_at_variant_level ?? false,
  };
}