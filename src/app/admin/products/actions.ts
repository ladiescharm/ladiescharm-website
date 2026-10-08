"use server";

import type { Product, ProductVariant } from "@/lib/types";
import { createAdminClient } from "@/utils/supabase/admin";
import slugify from "slugify";
import { generateSkuFromTitle } from "@/lib/sku";
import { requireAdmin } from "../actions";
import { PRODUCT_SELECT, mapProduct, type DbProduct } from "@/lib/data/products";
import { saveDarazDraft } from "@/lib/daraz-sync";
import { applyPercentage } from "@/lib/utils";
import { mapWithConcurrency } from "@/lib/concurrency";
import { normalizeHex } from "@/lib/colors";
import { variantImageRow, groupVariantsByImages, type ImageTags, type VariantImageRow } from "@/lib/variant-tags";

// Admin saving 0 for a price means "unpriced" → store null, not a literal 0.
const nullablePrice = (v: number | null | undefined): number | null =>
  v === 0 ? null : v ?? null;

// ── Type helpers ──────────────────────────────────────────────────────────────

export interface OptionInput {
  name: string;
  hasImages: boolean;
  values: OptionValueInput[];
}

export interface OptionValueInput {
  value: string;
  /** exact swatch color picked in the admin form, "#rrggbb" */
  hex?: string | null;
}

export interface VariantInput {
  optionValues: Record<string, string>;
  price: ProductVariant["price"];
  cost: ProductVariant["cost"];
  weight: ProductVariant["weight"];
  weight_unit: 'kg' | 'g';
  length: ProductVariant["length"];
  width: ProductVariant["width"];
  height: ProductVariant["height"];
  dimension_unit: 'cm' | 'm' | 'mm' | 'in';
  stock: ProductVariant["stock"];
  sku: ProductVariant["sku"];
  // Images for this specific combination, but scoped to only the option
  // groups flagged has_images = true (e.g. Color + Design, ignoring Size).
  // Every variant sharing that sub-combination is written with the same list.
  images: string[];
  // Admin-tagged differentiation points per image URL (fractions 0..1).
  // Written to variant_images.tag_x/tag_y — only set for shared photos.
  imageTags?: ImageTags;
}

export interface ProductFieldsInput {
  name: Product["name"];
  slug?: Product["slug"];
  categoryId: Product["category_id"];
  productDescription: Product["product_description"];
  highlights: string;
  tags: string[];
  isHidden: boolean;
  darazId?: number | null;
  options: OptionInput[];
  variants: VariantInput[];
  productImages: string[];
  price: number;
  cost: Product["cost"];
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  stock: number;
  sku: string;
  physicalSaleCount: number; // products.physical_sales_count — boosted physical "sold" bump
  // Shared unit for every weight/dimension value on this product.
  weightUnit: 'kg' | 'g';
  dimensionUnit: 'cm' | 'm' | 'mm' | 'in';
  // true  = weight/length/width/height are captured per variant (product-level values are null)
  // false = weight/length/width/height are shared across all variants (stored on the product)
  dimensionsAtVariantLevel: boolean;
}

export type CreateProductInput = ProductFieldsInput;

// Each existing variant carries its DB id so the update path can tell
// "keep + update" apart from "brand new, needs insert" apart from
// "existed before, absent now → delete". New rows the form added during
// this edit session simply won't have an id.
export interface EditVariantInput extends VariantInput {
  id?: number;
}

export interface UpdateProductInput extends Omit<ProductFieldsInput, "variants"> {
  productId: number;
  variants: EditVariantInput[];
  // Image URLs that existed on load and are still present after edits.
  // Anything previously on the product but missing from this list gets
  // deleted from product_images; anything in productImages but not in
  // here is a brand-new upload and gets inserted.
  keptProductImageUrls: string[];
}

// ── Create Product action ────────────────────────────────────────────────────

export async function createProduct(input: CreateProductInput) {
  await requireAdmin();

  const admin = createAdminClient();

  const slug = input.slug?.trim() || slugify(input.name, { lower: true, strict: true });

  // 1. Insert product
  const { data: product, error: productError } = await admin
    .from("products")
    .insert({
      name: input.name,
      slug,
      category_id: input.categoryId,
      product_description: input.productDescription || null,
      highlights: input.highlights || null,
      tags: input.tags.length ? input.tags : null,
      hidden: input.isHidden,
      daraz_id: input.darazId ?? null,
      price: nullablePrice(input.price),
      cost: nullablePrice(input.cost),
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.variants.length > 0 ? null : (input.stock ?? 0),
      sku: input.sku?.trim() || generateSkuFromTitle(input.name),
      physical_sales_count: Math.max(0, Math.trunc(input.physicalSaleCount) || 0),
      weight_unit: input.weightUnit,
      dimension_unit: input.dimensionUnit,
      dimensions_at_variant_level: input.dimensionsAtVariantLevel,
    })
    .select("id")
    .single();

  if (productError || !product) {
    return { error: productError?.message ?? "Failed to create product" };
  }

  const productId = product.id;

  if (input.productImages.length > 0) {
    const productImages = input.productImages
      .filter(Boolean)
      .map((imageUrl, index) => ({
        product_id: productId,
        image_url: imageUrl,
        sort_order: index,
      }));

    if (productImages.length > 0) {
      const { error: productImageError } = await admin.from("product_images").insert(productImages);
      if (productImageError) return { error: productImageError.message };
    }
  }

  // Build lookup: optionName → optionValueName → option_value_id
  const optionValueIdMap: Record<string, Record<string, number>> = {};

  // 2. Insert options and their values in one bulk insert each
  if (input.options.length > 0) {
    const { data: optionRows, error: optionError } = await admin
      .from("product_options")
      .insert(
        input.options.map((opt) => ({
          product_id: productId,
          name: opt.name,
          has_images: opt.hasImages,
        }))
      )
      .select("id, name");
    if (optionError || !optionRows) {
      return { error: optionError?.message ?? "Failed to create options" };
    }

    const optionIdByName = new Map(
      (optionRows as { id: number; name: string }[]).map((r) => [r.name, r.id])
    );

    const valueRows = input.options.flatMap((opt) =>
      opt.values.map((val) => ({
        option_id: optionIdByName.get(opt.name)!,
        value: val.value,
        hex: normalizeHex(val.hex),
      }))
    );
    if (valueRows.length > 0) {
      const { data: insertedValues, error: valueError } = await admin
        .from("product_option_values")
        .insert(valueRows)
        .select("id, option_id, value");
      if (valueError || !insertedValues) {
        return { error: valueError?.message ?? "Failed to create option values" };
      }

      const valueIdByKey = new Map(
        (insertedValues as { id: number; option_id: number; value: string }[]).map((r) => [
          `${r.option_id}\u0000${r.value}`,
          r.id,
        ])
      );
      for (const opt of input.options) {
        const optionId = optionIdByName.get(opt.name)!;
        optionValueIdMap[opt.name] = {};
        for (const val of opt.values) {
          optionValueIdMap[opt.name][val.value] =
            valueIdByKey.get(`${optionId}\u0000${val.value}`)!;
        }
      }
    } else {
      for (const opt of input.options) optionValueIdMap[opt.name] = {};
    }
  }

  // 3. Insert variants, variant_options, and variant_images
  if (input.variants.length > 0) {
    const { data: insertedVariants, error: variantError } = await admin
      .from("product_variants")
      .insert(
        input.variants.map((variant) => ({
          product_id: productId,
          price: nullablePrice(variant.price) ?? nullablePrice(input.price),
          cost: nullablePrice(variant.cost) ?? nullablePrice(input.cost),
          weight: input.dimensionsAtVariantLevel ? (variant.weight ?? input.weight ?? null) : null,
          length: input.dimensionsAtVariantLevel ? (variant.length ?? input.length ?? null) : null,
          width: input.dimensionsAtVariantLevel ? (variant.width ?? input.width ?? null) : null,
          height: input.dimensionsAtVariantLevel ? (variant.height ?? input.height ?? null) : null,
          stock: variant.stock ?? input.stock ?? 0,
          sku: variant.sku || input.sku || "",
          weight_unit: variant.weight_unit ?? input.weightUnit,
          dimension_unit: variant.dimension_unit ?? input.dimensionUnit,
        }))
      )
      .select("id");
    if (variantError || !insertedVariants) {
      return { error: variantError?.message ?? "Failed to create variants" };
    }

    // A single multi-row INSERT assigns serial ids in tuple order, so sorting
    // the returned ids maps them back to the input variants.
    const variantIds = (insertedVariants as { id: number }[])
      .map((r) => r.id)
      .sort((a, b) => a - b);
    if (variantIds.length !== input.variants.length) return { error: "Failed to create variants" };

    const allJoins: { variant_id: number; option_value_id: number }[] = [];
    const allImages: VariantImageRow[] = [];

    input.variants.forEach((variant, i) => {
      const variantId = variantIds[i];
      for (const [optionName, valueName] of Object.entries(variant.optionValues)) {
        const optionValueId = optionValueIdMap[optionName]?.[valueName];
        if (optionValueId != null) {
          allJoins.push({ variant_id: variantId, option_value_id: optionValueId });
        }
      }
      // Images are already scoped to the has_images option groups by the
      // form, so sibling variants sharing that sub-combo get the same list.
      variant.images.forEach((url, sortOrder) =>
        allImages.push(variantImageRow(variantId, url, sortOrder, variant.imageTags?.[url]))
      );
    });

    if (allJoins.length > 0) {
      const { error: joinError } = await admin.from("variant_options").insert(allJoins);
      if (joinError) return { error: joinError.message };
    }
    if (allImages.length > 0) {
      const { error: variantImgError } = await admin.from("variant_images").insert(allImages);
      if (variantImgError) return { error: variantImgError.message };
    }
  }

  return { productId };
}

// ── Update Product action ────────────────────────────────────────────────────

export async function updateProduct(input: UpdateProductInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const slug = input.slug?.trim() || slugify(input.name, { lower: true, strict: true });

  // 1. Update the product row itself.
  const { error: productError } = await admin
    .from("products")
    .update({
      name: input.name,
      slug,
      category_id: input.categoryId,
      product_description: input.productDescription || null,
      highlights: input.highlights || null,
      tags: input.tags.length ? input.tags : null,
      hidden: input.isHidden,
      daraz_id: input.darazId ?? null,
      price: nullablePrice(input.price),
      cost: nullablePrice(input.cost),
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.variants.length > 0 ? null : (input.stock ?? 0),
      sku: input.sku?.trim() || generateSkuFromTitle(input.name),
      physical_sales_count: Math.max(0, Math.trunc(input.physicalSaleCount) || 0),
      weight_unit: input.weightUnit,
      dimension_unit: input.dimensionUnit,
      dimensions_at_variant_level: input.dimensionsAtVariantLevel,
    })
    .eq("id", input.productId);

  if (productError) return { error: productError.message };

  // 2. Reconcile product images: delete removed ones, insert new ones.
  const { data: existingImageRows } = await admin
    .from("product_images")
    .select("id, image_url")
    .eq("product_id", input.productId);

  const keptUrlSet = new Set(input.keptProductImageUrls);
  const idsToDelete = (existingImageRows ?? [])
    .filter(row => !keptUrlSet.has(row.image_url))
    .map(row => row.id);

  if (idsToDelete.length > 0) {
    const { error: deleteImgError } = await admin.from("product_images").delete().in("id", idsToDelete);
    if (deleteImgError) return { error: deleteImgError.message };
  }

  const rowByUrl = new Map((existingImageRows ?? []).map(row => [row.image_url, row]));

  // Rewrite sort_order to match the UI's final order and insert any new URLs
  // (kept rows usually already exist — the order just needs persisting).
  const orderUpdates: { id: number; sort_order: number }[] = [];
  const rowsToInsert: { product_id: number; image_url: string; sort_order: number }[] = [];

  input.productImages.forEach((imageUrl, index) => {
    if (!imageUrl) return;
    const row = rowByUrl.get(imageUrl);
    if (row && !idsToDelete.includes(row.id)) {
      orderUpdates.push({ id: row.id, sort_order: index });
    } else if (!row) {
      rowsToInsert.push({ product_id: input.productId, image_url: imageUrl, sort_order: index });
    }
  });

  if (orderUpdates.length > 0) {
    const orderErrors = await mapWithConcurrency(orderUpdates, 8, async (row) => {
      const { error: orderError } = await admin
        .from("product_images")
        .update({ sort_order: row.sort_order })
        .eq("id", row.id);
      return orderError?.message ?? null;
    });
    const orderError = orderErrors.find(Boolean);
    if (orderError) return { error: orderError };
  }

  if (rowsToInsert.length > 0) {
    const { error: insertImgError } = await admin.from("product_images").insert(rowsToInsert);
    if (insertImgError) return { error: insertImgError.message };
  }

  // 3. Reconcile options + values. Simplest safe approach: wipe the
  // existing option tree for this product and rebuild it, since option
  // structure changes (renaming an option, adding/removing values) don't
  // map cleanly onto stable ids from the client. Variant rows themselves
  // are NOT touched here — only the option/value definitions. variant_options
  // join rows get rebuilt in step 4 once we know the new option_value_id for
  // every value. Variant images live on product_variants now (variant_images),
  // untouched by this option rebuild.
  const { data: existingOptionRows } = await admin
    .from("product_options")
    .select("id")
    .eq("product_id", input.productId);

  const existingOptionIds = (existingOptionRows ?? []).map(row => row.id);
  if (existingOptionIds.length > 0) {
    // option_option_values cascades via FK in most schemas, but delete
    // explicitly in case cascade isn't configured.
    const { data: valueRows } = await admin
      .from("product_option_values")
      .select("id")
      .in("option_id", existingOptionIds);
    const valueIds = (valueRows ?? []).map(row => row.id);

    if (valueIds.length > 0) {
      await admin.from("variant_options").delete().in("option_value_id", valueIds);
      await admin.from("product_option_values").delete().in("id", valueIds);
    }
    await admin.from("product_options").delete().in("id", existingOptionIds);
  }

  const optionValueIdMap: Record<string, Record<string, number>> = {};

  // The old option tree was wiped above, so this is a plain bulk insert.
  if (input.options.length > 0) {
    const { data: optRows, error: optError } = await admin
      .from("product_options")
      .insert(
        input.options.map((opt) => ({
          product_id: input.productId,
          name: opt.name,
          has_images: opt.hasImages,
        }))
      )
      .select("id, name");
    if (optError || !optRows) return { error: optError?.message ?? "Failed to create options" };

    const optionIdByName = new Map(
      (optRows as { id: number; name: string }[]).map((r) => [r.name, r.id])
    );

    const valueRows = input.options.flatMap((opt) =>
      opt.values.map((val) => ({
        option_id: optionIdByName.get(opt.name)!,
        value: val.value,
        hex: normalizeHex(val.hex),
      }))
    );
    if (valueRows.length > 0) {
      const { data: valRows, error: valError } = await admin
        .from("product_option_values")
        .insert(valueRows)
        .select("id, option_id, value");
      if (valError || !valRows) return { error: valError?.message ?? "Failed to create option values" };

      const valueIdByKey = new Map(
        (valRows as { id: number; option_id: number; value: string }[]).map((r) => [
          `${r.option_id}\u0000${r.value}`,
          r.id,
        ])
      );
      for (const opt of input.options) {
        const optionId = optionIdByName.get(opt.name)!;
        optionValueIdMap[opt.name] = {};
        for (const val of opt.values) {
          optionValueIdMap[opt.name][val.value] =
            valueIdByKey.get(`${optionId}\u0000${val.value}`)!;
        }
      }
    } else {
      for (const opt of input.options) optionValueIdMap[opt.name] = {};
    }
  }

  // 4. Reconcile variants: update existing rows (by id), insert new
  // combinations, and delete combinations that were removed from the form.
  const { data: existingVariantRows } = await admin
    .from("product_variants")
    .select("id")
    .eq("product_id", input.productId);

  const existingVariantIds = new Set((existingVariantRows ?? []).map(row => row.id));
  const keptVariantIds = new Set(input.variants.filter(v => v.id != null).map(v => v.id as number));
  const variantIdsToDelete = [...existingVariantIds].filter(id => !keptVariantIds.has(id));

  // Variants referenced by past orders shouldn't be hard-deleted — check
  // order_items first and only delete variants nobody has ordered. Anything
  // still referenced is left in place but could optionally be hidden by
  // setting availability to false; here we just skip deleting it so order
  // history stays intact.
  let deletableVariantIds = variantIdsToDelete;
  if (variantIdsToDelete.length > 0) {
    const { data: referencedRows } = await admin
      .from("order_items")
      .select("variant_id")
      .in("variant_id", variantIdsToDelete);
    const referencedIds = new Set((referencedRows ?? []).map(row => row.variant_id));
    deletableVariantIds = variantIdsToDelete.filter(id => !referencedIds.has(id));
  }

  if (deletableVariantIds.length > 0) {
    await admin.from("variant_options").delete().in("variant_id", deletableVariantIds);
    await admin.from("variant_images").delete().in("variant_id", deletableVariantIds);
    const { error: deleteVariantError } = await admin.from("product_variants").delete().in("id", deletableVariantIds);
    if (deleteVariantError) return { error: deleteVariantError.message };
  }

  const variantPayload = (variant: (typeof input.variants)[number]) => ({
    product_id: input.productId,
    price: nullablePrice(variant.price) ?? nullablePrice(input.price),
    cost: nullablePrice(variant.cost) ?? nullablePrice(input.cost),
    weight: input.dimensionsAtVariantLevel ? (variant.weight ?? input.weight ?? null) : null,
    length: input.dimensionsAtVariantLevel ? (variant.length ?? input.length ?? null) : null,
    width: input.dimensionsAtVariantLevel ? (variant.width ?? input.width ?? null) : null,
    height: input.dimensionsAtVariantLevel ? (variant.height ?? input.height ?? null) : null,
    stock: variant.stock ?? input.stock ?? 0,
    sku: variant.sku || input.sku || "",
    weight_unit: variant.weight_unit ?? input.weightUnit,
    dimension_unit: variant.dimension_unit ?? input.dimensionUnit,
  });

  const toUpdate: { index: number; variant: (typeof input.variants)[number]; id: number }[] = [];
  const toInsert: { index: number; variant: (typeof input.variants)[number] }[] = [];
  input.variants.forEach((variant, index) => {
    if (variant.id != null && existingVariantIds.has(variant.id)) {
      toUpdate.push({ index, variant, id: variant.id });
    } else {
      toInsert.push({ index, variant });
    }
  });

  const finalVariantIds: number[] = new Array(input.variants.length);

  if (toUpdate.length > 0) {
    const updateErrors = await mapWithConcurrency(toUpdate, 8, async ({ id, variant }) => {
      const { error } = await admin
        .from("product_variants")
        .update(variantPayload(variant))
        .eq("id", id);
      return error?.message ?? null;
    });
    const updateError = updateErrors.find(Boolean);
    if (updateError) return { error: updateError };
    for (const { index, id } of toUpdate) finalVariantIds[index] = id;
  }

  if (toInsert.length > 0) {
    const { data: insertedVariants, error: insertVariantError } = await admin
      .from("product_variants")
      .insert(toInsert.map(({ variant }) => variantPayload(variant)))
      .select("id");
    if (insertVariantError || !insertedVariants) {
      return { error: insertVariantError?.message ?? "Failed to create new variant" };
    }
    const newVariantIds = (insertedVariants as { id: number }[])
      .map((r) => r.id)
      .sort((a, b) => a - b);
    if (newVariantIds.length !== toInsert.length) return { error: "Failed to create new variant" };
    toInsert.forEach(({ index }, i) => (finalVariantIds[index] = newVariantIds[i]));
  }

  // Rebuild variant_options joins and variant_images for every variant in the
  // draft in bulk — the option-tree wipe above already removed stale joins.
  const allJoins: { variant_id: number; option_value_id: number }[] = [];
  const allImages: VariantImageRow[] = [];
  input.variants.forEach((variant, index) => {
    const variantId = finalVariantIds[index];
    for (const [optionName, valueName] of Object.entries(variant.optionValues)) {
      const optionValueId = optionValueIdMap[optionName]?.[valueName];
      if (optionValueId != null) {
        allJoins.push({ variant_id: variantId, option_value_id: optionValueId });
      }
    }
    variant.images.forEach((url, sortOrder) =>
      allImages.push(variantImageRow(variantId, url, sortOrder, variant.imageTags?.[url]))
    );
  });

  if (finalVariantIds.length > 0) {
    const { error: clearImgError } = await admin
      .from("variant_images")
      .delete()
      .in("variant_id", finalVariantIds);
    if (clearImgError) return { error: clearImgError.message };
  }
  if (allJoins.length > 0) {
    const { error: joinError } = await admin.from("variant_options").insert(allJoins);
    if (joinError) return { error: joinError.message };
  }
  if (allImages.length > 0) {
    const { error: variantImgError } = await admin.from("variant_images").insert(allImages);
    if (variantImgError) return { error: variantImgError.message };
  }

  return { productId: input.productId };
}

// ── Delete Product action ────────────────────────────────────────────────────

export async function deleteProduct(productId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  // Block deletion if the product has been ordered — deleting would orphan
  // order history. Point the admin at deactivating it instead.
  const { data: variantRows } = await admin
    .from("product_variants")
    .select("id")
    .eq("product_id", productId);
  const variantIds = (variantRows ?? []).map(row => row.id);

  if (variantIds.length > 0) {
    const { count } = await admin
      .from("order_items")
      .select("id", { count: "exact", head: true })
      .in("variant_id", variantIds);

    if ((count ?? 0) > 0) {
      return { error: "This product has past orders and can't be deleted. Set its stock to 0 or unfeature it instead." };
    }
  }

  // Capture daraz link before deletion
  const { data: product } = await admin
    .from("products")
    .select("daraz_id")
    .eq("id", productId)
    .maybeSingle<{ daraz_id: number | null }>();

  const { error } = await admin.from("products").delete().eq("id", productId);
  if (error) return { error: error.message };

  // Mark the Daraz listing as discarded so catalog sync stops offering it
  if (product?.daraz_id != null) {
    try {
      const { markDarazDecision } = await import("@/lib/daraz-sync");
      await markDarazDecision(String(product.daraz_id), "discarded", productId);
    } catch (err) {
      console.error("[deleteProduct] failed to mark daraz id discarded:", err);
    }
  }

  return { success: true };
}

// ── Get single product (for edit) ────────────────────────────────────────────

export async function getAdminProductForEdit(productId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: product, error } = await admin
    .from("products")
    .select(`
      id, name, slug, category_id, product_description, highlights, tags,
      hidden, daraz_id, price, cost, weight, length, width, height,
      stock, sku, physical_sales_count, weight_unit, dimension_unit, dimensions_at_variant_level,
      whatsapp_pushed_at,
      product_images(image_url, sort_order),
      product_options(
        id, name, has_images,
        product_option_values(id, value, hex)
      ),
      product_variants(
        id, price, cost, weight, length, width, height, stock, sku,
        weight_unit, dimension_unit,
        variant_options(
          product_option_values(value, product_options(name))
        ),
        variant_images(image_url, sort_order, tag_x, tag_y)
      )
    `)
    .eq("id", productId)
    .single();

  if (error || !product) return { error: error?.message ?? "Product not found" };

  return { product };
}

// ── Get all products (for listing) ───────────────────────────────────────────
// Uses the SAME select + mapper as the customer side so stock/price are
// derived once, in one place (lib/data/products.ts). The old hand-rolled
// variant-only sum showed 0 for products that keep stock on products.stock
// (no variants) even though the storefront displayed them fine.

export async function getAdminProducts() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("products")
    .select(PRODUCT_SELECT)
    .order("created_at", { ascending: false });

  if (error) return { error: error.message, products: [] };
  return { products: (data as unknown as DbProduct[]).map(mapProduct) };
}

// ── Inline cell updates (data grid) ──────────────────────────────────────────

export interface ProductCellPatch {
  name?: string;
  sku?: string;
  category_id?: string | null;
  price?: number;
  cost?: number | null;
  physical_sales_count?: number;
  daraz_id?: number | null;
  stock?: number;
  product_description?: string;
  highlights?: string;
  tags?: string;
  hidden?: boolean;
}

/**
 * Persists inline grid edits. Only the fields present in `patch` are written.
 * Stock is product-level and only writable while the product has no variants —
 * once variants exist, per-variant stock owns the total.
 */
export async function updateProductCells(productId: number, patch: ProductCellPatch) {
  await requireAdmin();
  const admin = createAdminClient();

  const updates: Record<string, unknown> = {};

  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { error: "Name can't be empty" };
    updates.name = name;
    updates.slug = slugify(name, { lower: true, strict: true });
  }
  if (patch.sku !== undefined) {
    updates.sku = patch.sku.trim() || null;
  }
  if (patch.daraz_id !== undefined) {
    const v = patch.daraz_id;
    if (v === null || v === 0) {
      updates.daraz_id = null;
    } else {
      const id = Math.trunc(Number(v));
      if (!Number.isFinite(id) || id < 0) return { error: "Invalid Daraz ID" };
      updates.daraz_id = id;
    }
  }
  if (patch.category_id !== undefined) {
    const raw = patch.category_id;
    updates.category_id = raw === null || raw === "" ? null : Number(raw);
  }
  if (patch.price !== undefined) {
    const price = Number(patch.price);
    if (!Number.isFinite(price) || price < 0) return { error: "Invalid price" };
    updates.price = price === 0 ? null : price;
  }
  if (patch.cost !== undefined) {
    const cost = nullablePrice(patch.cost);
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) return { error: "Invalid cost" };
    updates.cost = cost;
  }
  if (patch.physical_sales_count !== undefined) {
    const physical = Math.trunc(Number(patch.physical_sales_count));
    if (!Number.isFinite(physical) || physical < 0) return { error: "Invalid physical sale count" };
    updates.physical_sales_count = physical;
  }
  if (patch.product_description !== undefined) {
    updates.product_description = patch.product_description || null;
  }
  if (patch.highlights !== undefined) {
    updates.highlights = patch.highlights || null;
  }
  if (patch.tags !== undefined) {
    updates.tags = patch.tags
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
  }
  if (patch.stock !== undefined) {
    const { count } = await admin
      .from("product_variants")
      .select("id", { count: "exact", head: true })
      .eq("product_id", productId);
    if ((count ?? 0) > 0) {
      return { error: "Stock is managed per variant for this product." };
    }
    const stock = Math.trunc(Number(patch.stock));
    if (!Number.isFinite(stock) || stock < 0) return { error: "Invalid stock" };
    updates.stock = stock;
  }

  if (patch.hidden !== undefined) updates.hidden = patch.hidden;

  if (Object.keys(updates).length === 0) return { success: true };

  const { error } = await admin.from("products").update(updates).eq("id", productId);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Per-variant inline updates (variant popup on the data grid) ──────────────

export interface VariantCellUpdate {
  id: number;
  price?: number | null;
  stock?: number;
  cost?: number | null;
  sku?: string | null;
}

/**
 * Saves label-wise variant edits from the product grid's variant popup.
 * One entry per variant; only fields present are written. `productId` guards
 * every update so a variant can't be touched from another product's popup.
 */
export async function updateProductVariants(
  productId: number,
  updates: VariantCellUpdate[]
) {
  await requireAdmin();
  const admin = createAdminClient();

  if (!updates.length) return { success: true };

  // Validate + shape every patch first (no DB), then apply them with bounded
  // concurrency — each variant has a distinct patch, so there's no bulk form.
  const patches: { id: number; patch: Record<string, unknown> }[] = [];
  for (const u of updates) {
    if (!Number.isFinite(u.id) || u.id <= 0) return { error: "Invalid variant id" };
    const patch: Record<string, unknown> = {};
    if (u.price !== undefined) {
      const price = nullablePrice(u.price);
      if (price !== null && (!Number.isFinite(price) || price < 0)) return { error: "Invalid price" };
      patch.price = price;
    }
    if (u.stock !== undefined) {
      const stock = Math.trunc(Number(u.stock));
      if (!Number.isFinite(stock) || stock < 0) return { error: "Invalid stock" };
      patch.stock = stock;
    }
    if (u.cost !== undefined) {
      const cost = nullablePrice(u.cost);
      if (cost !== null && (!Number.isFinite(cost) || cost < 0)) return { error: "Invalid cost" };
      patch.cost = cost;
    }
    if (u.sku !== undefined) {
      patch.sku = u.sku?.trim() || null;
    }
    if (Object.keys(patch).length === 0) continue;
    patches.push({ id: u.id, patch });
  }

  const errors = await mapWithConcurrency(patches, 8, async ({ id, patch }) => {
    const { error } = await admin
      .from("product_variants")
      .update(patch)
      .eq("id", id)
      .eq("product_id", productId);
    return error?.message ?? null;
  });
  const updateError = errors.find(Boolean);
  if (updateError) return { error: updateError };
  return { success: true };
}

// ── Bulk price update ────────────────────────────────────────────────────────

export interface BulkPriceUpdateInput {
  productIds: number[];
  percentage: number;
  charmRounding: boolean;
}

export async function bulkUpdatePrices(input: BulkPriceUpdateInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const { productIds, percentage, charmRounding } = input;

  if (!productIds.length) return { error: "No products selected" };
  if (!Number.isFinite(percentage)) return { error: "Invalid percentage" };

  let updatedProducts = 0;
  let updatedVariants = 0;

  // Update product-level prices: read all rows in one query, then one update
  // per changed row (each has a distinct new price, so no bulk statement).
  const { data: productRows } = await admin
    .from("products")
    .select("id, price")
    .in("id", productIds);

  const pricedProducts = (productRows ?? []).filter((p) => p.price != null);
  const productErrors = await mapWithConcurrency(pricedProducts, 8, async (p) => {
    const { error } = await admin
      .from("products")
      .update({ price: applyPercentage(p.price as number, percentage, charmRounding) })
      .eq("id", p.id);
    return error?.message ?? null;
  });
  updatedProducts = productErrors.filter((e) => e == null).length;

  // Update variant-level prices
  const { data: variants } = await admin
    .from("product_variants")
    .select("id, price")
    .in("product_id", productIds);

  const pricedVariants = (variants ?? []).filter((v) => v.price != null);
  const variantErrors = await mapWithConcurrency(pricedVariants, 8, async (v) => {
    const { error } = await admin
      .from("product_variants")
      .update({ price: applyPercentage(v.price as number, percentage, charmRounding) })
      .eq("id", v.id);
    return error?.message ?? null;
  });
  updatedVariants = variantErrors.filter((e) => e == null).length;

  return { updatedProducts, updatedVariants };
}

/** Data the Instagram post modal needs: product images (ordered) and a
 * pre-filled caption. */
export async function getInstagramPostDraft(
  productId: number
): Promise<{ error: string } | { images: { url: string; label: string }[]; caption: string }> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: product, error } = await admin
    .from("products")
    .select(`id, name, slug, price, product_description, tags,
      product_images ( image_url ),
      product_variants ( id, variant_options ( product_option_values ( value ) ), variant_images ( image_url, sort_order ) )`)
    .eq("id", productId)
    .order("sort_order", { foreignTable: "product_images" })
    .single();
  if (error || !product) return { error: "Product not found" };

  const { aiInstagramCopy, buildInstagramCaption } = await import("@/lib/instagram-card");

  const images: { url: string; label: string }[] = [];
  const seen = new Set<string>();
  const push = (url: string | null | undefined, label: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    images.push({ url, label });
  };
  const productImages = ((product.product_images ?? []) as { image_url: string | null }[]).map((i) => i.image_url);
  // Product-level photos first, then each variant's own photos in order.
  for (const url of productImages) push(url, "Photo");
  const variants = (product.product_variants ?? []) as Array<{
    variant_options?: Array<{ product_option_values?: { value?: string } | { value?: string }[] | null }> | null;
    variant_images?: { image_url: string | null; sort_order: number | null }[] | null;
  }>;
  // Collect each variant's option values + photos, then hand to the shared-photo
  // detector: when several variants live in the SAME photo, suggest it once,
  // labeled with every variant it shows.
  const variantItems: { comboKey: string; combo: Record<string, string>; images: string[] }[] = [];
  for (const variant of variants.slice(0, 60)) {
    const labelValues: string[] = [];
    for (const vo of variant.variant_options ?? []) {
      const pov = vo.product_option_values;
      if (Array.isArray(pov)) {
        for (const p of pov) if (p?.value) labelValues.push(p.value);
      } else if (pov?.value) {
        labelValues.push(pov.value);
      }
    }
    const combo: Record<string, string> = {};
    labelValues.forEach((v, i) => {
      combo[`o${i}`] = v;
    });
    const variantImages = (variant.variant_images ?? [])
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u));
    if (variantImages.length === 0) continue;
    variantItems.push({
      comboKey: JSON.stringify(combo),
      combo,
      images: variantImages,
    });
  }
  const sharedGroups = groupVariantsByImages(variantItems);
  const groupByMember = new Map(sharedGroups.flatMap((g) => g.members.map((m) => [m.comboKey, g] as const)));
  const groupLabel = (g: { members: { label: string }[] }) =>
    Array.from(new Set(g.members.map((m) => m.label))).join(", ");
  const pushedGroups = new Set<string>();
  for (const item of variantItems) {
    const g = groupByMember.get(item.comboKey);
    if (g) {
      if (pushedGroups.has(g.sig)) continue;
      pushedGroups.add(g.sig);
      for (const url of g.images) push(url, groupLabel(g));
    } else {
      for (const url of item.images) push(url, Object.values(item.combo).filter(Boolean).join(", ") || "Variant");
    }
  }

  const cardProduct = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    product_description: product.product_description,
    tags: product.tags ?? [],
  };

  return {
    images,
    // One Gemini call rewrites the description into a post body and picks the
    // hashtags; falls back to a trimmed teaser when the API is unavailable.
    caption: buildInstagramCaption(cardProduct, await aiInstagramCopy(cardProduct)),
  };
}

/** Publish a product to Instagram as a carousel: the selected product images
 * in order, then the Instagram card last (only when included). Falls back to a
 * single image post when exactly one item is selected. Caption is passed
 * through and editable. */
export async function postToInstagram(
  productId: number,
  input: { caption: string; imageUrls: string[]; includeCard: boolean }
) {
  await requireAdmin();

  const { getInstagramAccessToken, GRAPH_API } = await import("@/lib/instagram");
  let instagram: { accessToken: string; igUserId: string };
  try {
    instagram = await getInstagramAccessToken();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Instagram not authorized." };
  }

  const { renderInstagramCardPng } = await import("@/lib/instagram-card");

  const caption = input.caption.trim().slice(0, 2200);
  const imageUrls = input.imageUrls.slice(0, input.includeCard ? 19 : 20);
  const itemUrls = [...imageUrls];

  if (input.includeCard) {
    const admin = createAdminClient();
    const { png } = await renderInstagramCardPng(productId);
    const filePath = `instagram-posts/${productId}-${Date.now()}.png`;
    const { error: uploadError } = await admin.storage
      .from("images")
      .upload(filePath, png, { contentType: "image/png", upsert: false });
    if (uploadError) return { error: `Failed to upload card image: ${uploadError.message}` };
    const { data: urlData } = admin.storage.from("images").getPublicUrl(filePath);
    itemUrls.push(urlData.publicUrl);
  }

  if (itemUrls.length === 0) return { error: "Nothing selected to post." };

  const createMedia = async (what: string, body: Record<string, string>): Promise<string> => {
    const res = await fetch(`${GRAPH_API}/${instagram.igUserId}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: instagram.accessToken, ...body }),
    });
    const data = (await res.json()) as { id?: string; error?: { message?: string } };
    if (!res.ok || !data.id) {
      throw new Error(`Instagram rejected ${what}: ${data?.error?.message ?? JSON.stringify(data)}`);
    }
    return data.id;
  };

  const post = async (creationId: string): Promise<{ id?: string; error?: string }> => {
    const publishRes = await fetch(`${GRAPH_API}/${instagram.igUserId}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ creation_id: creationId, access_token: instagram.accessToken }),
    });
    const published = (await publishRes.json()) as { id?: string; error?: { message?: string } };
    if (!publishRes.ok) {
      return { error: `Instagram failed to publish: ${published?.error?.message ?? JSON.stringify(published)}` };
    }
    return { id: published.id };
  };

  try {
    if (itemUrls.length === 1) {
      const creationId = await createMedia("the image", { image_url: itemUrls[0], caption });
      const { id, error } = await post(creationId);
      return error ? { error } : { success: true, mediaId: id };
    }

    const children: string[] = [];
    for (const url of itemUrls) {
      children.push(await createMedia("an image", { image_url: url, is_carousel_item: "true" }));
    }

    const creationId = await createMedia("the carousel", {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption,
    });
    const { id, error } = await post(creationId);
    return error ? { error } : { success: true, mediaId: id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to post to Instagram." };
  }
}

/** Persist an admin's manual form edits back into a Daraz draft. */
export async function saveDarazDraftAction(darazId: string, product: Record<string, unknown>) {
  await requireAdmin();
  const id = Number(darazId);
  if (!Number.isFinite(id) || id < 0) return { error: "Invalid Daraz ID" };
  product = { ...product, daraz_id: id };
  await saveDarazDraft(darazId, product);
  return { ok: true };
}

/** Build the data the Daraz post dialog needs: product, images, variants,
 * package dims, prefilled attributes, and — when the product was synced from
 * Daraz — its Daraz category. */
export async function getDarazPostDraft(productId: number) {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: product, error } = await admin
    .from("products")
    .select(
      "id, name, slug, daraz_id, price, sku, weight, weight_unit, length, width, height, dimension_unit, product_description, highlights, tags, product_images ( image_url, sort_order ), product_options ( id, name, has_images, product_option_values ( id, value ) ), product_variants ( id, price, stock, sku, weight, weight_unit, length, width, height, dimension_unit, variant_options ( product_option_values ( option_id, value ) ), variant_images ( image_url, sort_order ) )"
    )
    .eq("id", productId)
    .order("sort_order", { foreignTable: "product_images" })
    .single();
  if (error || !product) return { error: "Product not found" };

  const images = ((product.product_images ?? []) as { image_url: string | null }[])
    .map((i) => i.image_url)
    .filter((u): u is string => Boolean(u));

  type RawParentOption = { id: number; name: string; product_option_values?: { id: number; value: string }[] };
  type RawVariant = {
    id: number;
    price: number | null;
    stock: number;
    sku: string | null;
    weight: number | null;
    weight_unit: string | null;
    length: number | null;
    width: number | null;
    height: number | null;
    dimension_unit: string | null;
    variant_options?: { product_option_values?: { option_id: number; value: string } | { option_id: number; value: string }[] }[];
    variant_images?: { image_url: string | null }[];
  };

  const parentOptions = ((product.product_options ?? []) as RawParentOption[]).map((o) => ({
    id: o.id,
    name: o.name,
    values: (o.product_option_values ?? []).map((v) => v.value),
  }));
  const optionNameById = new Map(parentOptions.map((o) => [o.id, o.name]));
  const optionIdxSort = (name: string) => {
    const i = parentOptions.findIndex((o) => o.name === name);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };

  const variants = ((product.product_variants ?? []) as RawVariant[])
    .map((v, i) => {
      const toPovs = (vo: { product_option_values?: unknown }): { option_id: number; value: string }[] => {
        const pov = vo?.product_option_values;
        if (Array.isArray(pov)) return pov as { option_id: number; value: string }[];
        if (pov && typeof pov === "object") return [pov as { option_id: number; value: string }];
        return [];
      };
      const rawOpts: { option_id: number; value: string }[] = [];
      for (const vo of (v.variant_options ?? []) as { product_option_values?: unknown }[]) rawOpts.push(...toPovs(vo));
      const options: Record<string, string> = {};
      for (const o of rawOpts) {
        const name = optionNameById.get(o.option_id) ?? `Option ${o.option_id}`;
        options[name] = o.value;
      }
      const ordered = Object.entries(options).sort(([a], [b]) => optionIdxSort(a) - optionIdxSort(b));
      return {
        sellerSku: v.sku?.trim() || `${product.slug}-${i + 1}`,
        price: (v.price ?? product.price) || 0,
        specialPrice: null,
        stock: v.stock,
        options: Object.fromEntries(ordered),
        images: ((v.variant_images ?? []) as { image_url: string | null }[])
          .map((vi) => vi.image_url)
          .filter((u): u is string => Boolean(u)),
      };
    });

  // Simple product (no variants): one default SKU so it can still be posted.
  if (variants.length === 0) {
    variants.push({
      sellerSku: product.sku?.trim() || `${product.slug}-1`,
      price: (product.price ?? 0) || 0,
      specialPrice: null,
      stock: 0,
      options: {},
      images,
    });
  }

  let linkedDarazCategory: { id: number; name: string } | null = null;
  if (product.daraz_id != null) {
    try {
      const { fetchDarazProduct, getDarazCategoryName } = await import("@/lib/daraz");
      const detail = await fetchDarazProduct(String(product.daraz_id));
      if (detail.category_id != null) {
        const name = await getDarazCategoryName(detail.category_id);
        linkedDarazCategory = { id: detail.category_id, name: name ?? String(detail.category_id) };
      }
    } catch {
      // Linked listing fetch failed — category still editable in the dialog.
    }
  }

  // Package dims: prefer product-level; fall back to the first SKU's dims
  // (Daraz stores them per SKU).
  const firstVariantDims = product.product_variants?.[0];
  const packageDims =
    product.weight != null || product.length != null
      ? {
          weight: product.weight,
          weightUnit: product.weight_unit ?? "kg",
          length: product.length,
          width: product.width,
          height: product.height,
          dimensionUnit: product.dimension_unit ?? "cm",
        }
      : firstVariantDims && (firstVariantDims.weight != null || firstVariantDims.length != null)
        ? {
            weight: firstVariantDims.weight,
            weightUnit: firstVariantDims.weight_unit ?? "kg",
            length: firstVariantDims.length,
            width: firstVariantDims.width,
            height: firstVariantDims.height,
            dimensionUnit: firstVariantDims.dimension_unit ?? "cm",
          }
        : null;

  const stripHtml = (s: string | null) => (s ? s.replace(/<[^>]*>/g, "").trim() : "");

  return {
    product: { id: product.id, name: product.name, slug: product.slug },
    linkedDarazCategory,
    categoryId: linkedDarazCategory?.id ?? null,
    images,
    variants,
    packageDims,
    sellerSku: product.sku?.trim() || product.slug,
    attributes: {
      name: product.name,
      short_description: stripHtml(product.highlights).slice(0, 255) || stripHtml(product.product_description).slice(0, 255),
      description: stripHtml(product.product_description).slice(0, 1500) || product.name,
      brand: "No Brand",
      model: product.slug,
      warranty_type: "No Warranty",
      warranty: "No Warranty",
      package_content: `${product.name} (1 item)`,
      hazmat: "No",
      recommended_time: "3",
      recommended_region: "IS,LA,AS,FS,GU,SW,KH,LH,ML,RW,SG,RY,PK,QI,BH,BT,SS,MB,MM,MT,SI,TA,KI,WH,ZK,DB,GD,JW,SW,AR,HR,DC",
    },
  };
}

/** All publishable Daraz leaf categories, for the post-to-Daraz category picker. */
export async function getDarazCategories() {
  await requireAdmin();
  try {
    const { getDarazCategories: fetchCategories } = await import("@/lib/daraz");
    return { categories: await fetchCategories() };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to load Daraz categories." };
  }
}

/** Attribute schema for a Daraz leaf category (/category/attributes/get), so
 * the post dialog can render the fields the category actually expects. */
export async function getDarazPostAttributes(categoryId: number) {
  await requireAdmin();
  try {
    const { getDarazCategoryAttributes } = await import("@/lib/daraz");
    const attrs = await getDarazCategoryAttributes(Number(categoryId));
    return { attributes: attrs };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to load category attributes." };
  }
}

/** Publish a store product as a new Daraz listing via /product/create. */
export async function postToDaraz(
  productId: number,
  input: {
    categoryId: number;
    sellerSku: string;
    attributes: Record<string, string>;
    skus: { sellerSku: string; price: number; specialPrice: number | null; stock: number; options: string; image?: string }[];
    images: string[];
    packageDims?: { weight?: number | null; length?: number | null; width?: number | null; height?: number | null };
  }
) {
  await requireAdmin();
  if (!Number.isFinite(input.categoryId) || input.categoryId <= 0) return { error: "Pick a Daraz category first." };
  if (input.skus.length === 0) return { error: "No SKUs to post." };
  if (!input.attributes.name?.trim()) return { error: "Attribute 'name' is required." };

  const clean = (s: string) =>
    s.trim().replace(/[\u0000-\u001F\u007F]/g, "").replace(/\]\]>/g, "]]&gt;").slice(0, 5000);

  const {
    buildProductCreatePayload,
    createDarazProduct,
    getDarazCategoryAttributes,
    sanitizeDarazAttributes,
    ensureMandatoryDarazAttributes,
    mapSkusToDarazVariations,
    collapseDarazSkus,
    migrateDarazImage,
  } = await import("@/lib/daraz");

  const cleanedAttributes = Object.fromEntries(
    Object.entries(input.attributes)
      .filter(([k]) => k.trim().length > 0)
      .map(([k, v]) => [k.trim(), clean(v)])
  );

  let attributes = cleanedAttributes;
  let saleProps: Awaited<ReturnType<typeof getDarazCategoryAttributes>> = [];
  try {
    const schema = await getDarazCategoryAttributes(input.categoryId);
    saleProps = schema.filter((a) => a.is_sale_prop === 1);
    attributes = ensureMandatoryDarazAttributes(sanitizeDarazAttributes(cleanedAttributes, schema), schema);
    for (const prop of saleProps) delete attributes[prop.name];
  } catch (err) {
    console.error("[postToDaraz] failed to validate attributes against category schema:", err);
  }

  const skus = input.skus.map((s) => ({
    sellerSku: clean(s.sellerSku) || `SKU-${s.price}-${s.stock}`,
    price: s.price,
    specialPrice: s.specialPrice,
    stock: Math.max(0, Math.floor(s.stock)),
    variation: mapSkusToDarazVariations(clean(s.options), saleProps),
    image: s.image,
  }));
  const [publishedSkus, collapsed] = collapseDarazSkus(skus);

  // Daraz only accepts images hosted on its own CDN, so migrate every image
  // (per-SKU + product) before building the create payload.
  const imageSource = [...new Set([...input.images, ...publishedSkus.flatMap((s) => (s.image ? [s.image] : []))])];
  const migratedImages = new Map<string, string>();
  for (const url of imageSource) {
    try {
      migratedImages.set(url, await migrateDarazImage(url));
    } catch (err) {
      return {
        error: `Failed to migrate image to Daraz: ${err instanceof Error ? err.message : "network error"}`,
      };
    }
  }
  const images = input.images.map((u) => migratedImages.get(u) ?? u);
  const darazSkus = publishedSkus.map((s) => ({
    ...s,
    image: s.image ? migratedImages.get(s.image) ?? s.image : undefined,
  }));

  const payload = buildProductCreatePayload({
    categoryId: input.categoryId,
    attributes,
    skus: darazSkus,
    images,
    packageDims: input.packageDims,
    packageContent: attributes.package_content,
  });

  try {
    const data = await createDarazProduct(payload);
    const darazItemId = data?.item_id ?? null;
    let saveError: string | null = null;
    if (darazItemId) {
      const admin = createAdminClient();
      const { error } = await admin
        .from("products")
        .update({ daraz_id: Number(darazItemId) })
        .eq("id", productId);
      if (error) {
        console.error("[postToDaraz] failed to save daraz_id:", error.message);
        saveError = error.message;
      }
    }
    return { success: true, darazItemId, collapsed, saveError };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create Daraz listing." };
  }
}
