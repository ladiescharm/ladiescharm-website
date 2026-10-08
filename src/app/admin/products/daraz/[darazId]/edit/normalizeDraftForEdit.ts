import type { DarazProductSummary } from "@/lib/daraz";
import type { DimensionUnit, WeightUnit } from "@/lib/types";
import type { DraftOption } from "@/lib/product-variants";
import { normalizeHex } from "@/lib/colors";
import { imageTagsFromRows } from "@/lib/variant-tags";
import type { OptionInput } from "../../../actions";
import type { ExistingProductData } from "../../../ProductFormShared";

interface DraftVariantRow {
  price?: unknown;
  weight?: unknown;
  length?: unknown;
  width?: unknown;
  height?: unknown;
  stock?: unknown;
  sku?: unknown;
  variant_options?: { name?: unknown; value?: unknown }[];
  variant_images?: { image_url?: unknown; sort_order?: unknown; tag_x?: unknown; tag_y?: unknown }[];
}

const num = (x: unknown): number | null => {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};

const str = (x: unknown): string => (x == null ? "" : String(x));

/** Reshape a saved Daraz draft into the edit form's seed, mirroring normalizeProductForEdit. */
export function normalizeDraftForEdit(
  draft: Record<string, unknown>,
  detail: DarazProductSummary
): ExistingProductData {
  const darazId = Number(draft.daraz_id ?? detail.item_id);

  const options: OptionInput[] = Array.isArray(draft.product_options)
    ? (draft.product_options as DraftOption[]).map((opt) => ({
        name: str(opt.name),
        hasImages: opt.has_images === true || opt.has_images === "true",
        values: (opt.product_option_values ?? []).map((val) => ({
          value: str(val.value),
          hex: normalizeHex(val.hex),
        })),
      }))
    : [];

  const imageOptionNames = options.filter((o) => o.hasImages && o.name).map((o) => o.name);
  const variants = Array.isArray(draft.product_variants) ? (draft.product_variants as DraftVariantRow[]) : [];

  const variantDataMap: ExistingProductData["variantDataMap"] = {};
  const variantImagesMap: ExistingProductData["variantImagesMap"] = {};
  const variantTagMap: ExistingProductData["variantTagMap"] = {};
  for (const variant of variants) {
    const combo: Record<string, string> = {};
    for (const vo of (variant.variant_options ?? []).filter((v): v is { name?: unknown; value?: unknown } => v != null)) {
      const name = str(vo.name);
      if (name) combo[name] = str(vo.value);
    }
    const comboKey = JSON.stringify(combo);
    variantDataMap[comboKey] = {
      price: num(variant.price) ?? 0,
      weight: num(variant.weight) ?? undefined,
      length: num(variant.length) ?? undefined,
      width: num(variant.width) ?? undefined,
      height: num(variant.height) ?? undefined,
      stock: num(variant.stock) ?? 0,
      sku: str(variant.sku),
    };

    let imageComboKey: string | undefined;
    if (imageOptionNames.length > 0) {
      const imageCombo: Record<string, string> = {};
      imageOptionNames.forEach((n) => {
        if (combo[n] !== undefined) imageCombo[n] = combo[n];
      });
      imageComboKey = JSON.stringify(imageCombo);
      const images = (variant.variant_images ?? [])
        .slice()
        .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
        .map((img) => str(img.image_url));
      if (images.length > 0 && !variantImagesMap[imageComboKey]) {
        variantImagesMap[imageComboKey] = images;
      }
    }

    // Differentiation tags live on this variant's own DB row. When image
    // option groups exist they're keyed by the image sub-combo — every
    // variant sharing the same has_images values views the same photo, so the
    // tag is the sub-combo's, not the full variant combo's.
    const tags = imageTagsFromRows(
      (variant.variant_images ?? []).map((img) => ({
        image_url: str(img.image_url),
        tag_x: num(img.tag_x),
        tag_y: num(img.tag_y),
      }))
    );
    if (tags) variantTagMap[imageComboKey ?? comboKey] = tags;
  }

  const productImages = Array.isArray(draft.product_images)
    ? (draft.product_images as { image_url?: unknown; sort_order?: unknown }[])
        .slice()
        .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
        .map((img) => str(img.image_url))
    : detail.images;

  const hasRealOptions = options.some((o) => o.name && o.values.some((v) => v.value));
  const price = num(draft.price) ?? detail.price ?? 0;
  const stock = num(draft.stock) ?? detail.stock ?? 0;
  const sku = str(draft.sku) || str(detail.sku);
  const productDefaults = hasRealOptions
    ? {
        weight: num(draft.weight) ?? undefined,
        length: num(draft.length) ?? undefined,
        width: num(draft.width) ?? undefined,
        height: num(draft.height) ?? undefined,
      }
    : {
        price,
        weight: num(draft.weight) ?? undefined,
        length: num(draft.length) ?? undefined,
        width: num(draft.width) ?? undefined,
        height: num(draft.height) ?? undefined,
        stock,
        sku,
      };

  return {
    productId: -darazId,
    name: str(draft.name) || str(detail.name_en),
    slug: `daraz-${darazId}`,
    categoryId: draft.category_id != null ? String(draft.category_id) : "",
    productDescription: str(draft.product_description),
    highlights: str(draft.highlights),
    tags: Array.isArray(draft.tags) ? draft.tags.join(", ") : "",
    isHidden: draft.hidden === true,
    daraz_id: darazId,
    whatsapp_pushed_at: null,
    productImages,
    options,
    variantDataMap,
    variantImagesMap,
    variantTagMap,
    productDefaults,
    weightUnit: (draft.weight_unit as WeightUnit) ?? "kg",
    dimensionUnit: (draft.dimension_unit as DimensionUnit) ?? "cm",
    dimensionsAtVariantLevel: draft.dimensions_at_variant_level === true,
    physicalSaleCount: 0,
  };
}