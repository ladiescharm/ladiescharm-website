"use server";

import type { Product, ProductVariant } from "@/lib/types";
import { createAdminClient } from "@/utils/supabase/admin";
import slugify from "slugify";
import { generateSkuFromTitle } from "@/lib/sku";
import { requireAdmin } from "../actions";
import { PRODUCT_SELECT, mapProduct, type DbProduct } from "@/lib/data/products";
import { saveDarazDraft } from "@/lib/daraz-sync";
import { charmRound } from "@/lib/utils";

// ── Type helpers ──────────────────────────────────────────────────────────────

export interface OptionInput {
  name: string;
  hasImages: boolean;
  values: OptionValueInput[];
}

export interface OptionValueInput {
  value: string;
}

export interface VariantInput {
  optionValues: Record<string, string>;
  price: ProductVariant["price"];
  specialPrice: ProductVariant["special_price"];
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
  specialPrice: number | null;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  stock: number;
  sku: string;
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
      price: input.price ?? 0,
      special_price: input.specialPrice ?? null,
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.stock ?? 0,
      sku: input.sku?.trim() || generateSkuFromTitle(input.name),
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

  // 2. Insert options, values, and images
  for (const opt of input.options) {
    const { data: optionRow, error: optionError } = await admin
      .from("product_options")
      .insert({ product_id: productId, name: opt.name, has_images: opt.hasImages })
      .select("id")
      .single();

    if (optionError || !optionRow) {
      return { error: optionError?.message ?? "Failed to create option" };
    }

    optionValueIdMap[opt.name] = {};

    for (const val of opt.values) {
      const { data: valueRow, error: valueError } = await admin
        .from("product_option_values")
        .insert({ option_id: optionRow.id, value: val.value })
        .select("id")
        .single();

      if (valueError || !valueRow) {
        return { error: valueError?.message ?? "Failed to create option value" };
      }

      optionValueIdMap[opt.name][val.value] = valueRow.id;
    }
  }

  // 3. Insert variants, variant_options, and variant_images
  for (const variant of input.variants) {
    const { data: variantRow, error: variantError } = await admin
      .from("product_variants")
      .insert({
        product_id: productId,
        price: variant.price ?? input.price ?? 0,
        special_price: variant.specialPrice ?? input.specialPrice ?? null,
        weight: input.dimensionsAtVariantLevel ? (variant.weight ?? input.weight ?? null) : null,
        length: input.dimensionsAtVariantLevel ? (variant.length ?? input.length ?? null) : null,
        width: input.dimensionsAtVariantLevel ? (variant.width ?? input.width ?? null) : null,
        height: input.dimensionsAtVariantLevel ? (variant.height ?? input.height ?? null) : null,
        stock: variant.stock ?? input.stock ?? 0,
        sku: variant.sku || input.sku || "",
        weight_unit: variant.weight_unit ?? input.weightUnit,
        dimension_unit: variant.dimension_unit ?? input.dimensionUnit,
      })
      .select("id")
      .single();

    if (variantError || !variantRow) {
      return { error: variantError?.message ?? "Failed to create variant" };
    }

    // Insert variant_options join rows
    const joinRows = Object.entries(variant.optionValues).map(([optionName, valueName]) => ({
      variant_id: variantRow.id,
      option_value_id: optionValueIdMap[optionName]?.[valueName],
    })).filter(r => r.option_value_id != null);

    if (joinRows.length > 0) {
      const { error: joinError } = await admin.from("variant_options").insert(joinRows);
      if (joinError) return { error: joinError.message };
    }

    // Insert this variant's images (already scoped to the has_images
    // option groups by the form, so sibling variants sharing that
    // sub-combo simply get the same list written again here).
    if (variant.images.length > 0) {
      const variantImageRows = variant.images.map((url, i) => ({
        variant_id: variantRow.id,
        image_url: url,
        sort_order: i,
      }));
      const { error: variantImgError } = await admin.from("variant_images").insert(variantImageRows);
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
      price: input.price ?? 0,
      special_price: input.specialPrice ?? null,
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.stock ?? 0,
      sku: input.sku?.trim() || generateSkuFromTitle(input.name),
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
    for (const row of orderUpdates) {
      const { error: orderError } = await admin
        .from("product_images")
        .update({ sort_order: row.sort_order })
        .eq("id", row.id);
      if (orderError) return { error: orderError.message };
    }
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

  for (const opt of input.options) {
    const row = { product_id: input.productId, name: opt.name, has_images: opt.hasImages };
    const { data: optRows } = await admin
      .from("product_options")
      .upsert(row, { onConflict: "product_id,name", ignoreDuplicates: true })
      .select("id");
    let optionRow = optRows?.[0];
    if (!optionRow) {
      const { data: existing } = await admin
        .from("product_options")
        .select("id")
        .eq("product_id", input.productId)
        .eq("name", opt.name)
        .single();
      optionRow = existing ?? undefined;
    }

    if (!optionRow) {
      return { error: `Failed to upsert option "${opt.name}"` };
    }

    optionValueIdMap[opt.name] = {};

    for (const val of opt.values) {
      const { data: valRows } = await admin
        .from("product_option_values")
        .upsert({ option_id: optionRow.id, value: val.value }, { ignoreDuplicates: true })
        .select("id");
      let valueRow = valRows?.[0];
      if (!valueRow) {
        const { data: existing } = await admin
          .from("product_option_values")
          .select("id")
          .eq("option_id", optionRow.id)
          .eq("value", val.value)
          .single();
        valueRow = existing ?? undefined;
      }

      if (!valueRow) {
        return { error: `Failed to upsert option value "${val.value}"` };
      }

      optionValueIdMap[opt.name][val.value] = valueRow.id;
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

  for (const variant of input.variants) {
    const variantPayload = {
      product_id: input.productId,
      price: variant.price ?? input.price ?? 0,
      special_price: variant.specialPrice ?? input.specialPrice ?? null,
      weight: input.dimensionsAtVariantLevel ? (variant.weight ?? input.weight ?? null) : null,
      length: input.dimensionsAtVariantLevel ? (variant.length ?? input.length ?? null) : null,
      width: input.dimensionsAtVariantLevel ? (variant.width ?? input.width ?? null) : null,
      height: input.dimensionsAtVariantLevel ? (variant.height ?? input.height ?? null) : null,
      stock: variant.stock ?? input.stock ?? 0,
      sku: variant.sku || input.sku || "",
      weight_unit: variant.weight_unit ?? input.weightUnit,
      dimension_unit: variant.dimension_unit ?? input.dimensionUnit,
    };

    let variantId = variant.id;

    if (variantId != null && existingVariantIds.has(variantId)) {
      const { error: updateVariantError } = await admin
        .from("product_variants")
        .update(variantPayload)
        .eq("id", variantId);
      if (updateVariantError) return { error: updateVariantError.message };
    } else {
      const { data: insertedVariant, error: insertVariantError } = await admin
        .from("product_variants")
        .insert(variantPayload)
        .select("id")
        .single();
      if (insertVariantError || !insertedVariant) {
        return { error: insertVariantError?.message ?? "Failed to create new variant" };
      }
      variantId = insertedVariant.id;
    }

    const joinRows = Object.entries(variant.optionValues).map(([optionName, valueName]) => ({
      variant_id: variantId,
      option_value_id: optionValueIdMap[optionName]?.[valueName],
    })).filter(r => r.option_value_id != null);

    if (joinRows.length > 0) {
      const { error: joinError } = await admin.from("variant_options").insert(joinRows);
      if (joinError) return { error: joinError.message };
    }

    // Reconcile this variant's images: simplest safe approach given the
    // small counts involved — wipe and rewrite, same pattern as the option
    // tree above. Sibling variants sharing the same has_images sub-combo
    // each get their own copy of the same URLs.
    await admin.from("variant_images").delete().eq("variant_id", variantId);
    if (variant.images.length > 0) {
      const variantImageRows = variant.images.map((url, i) => ({
        variant_id: variantId,
        image_url: url,
        sort_order: i,
      }));
      const { error: variantImgError } = await admin.from("variant_images").insert(variantImageRows);
      if (variantImgError) return { error: variantImgError.message };
    }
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
      hidden, daraz_id, price, special_price, weight, length, width, height,
      stock, sku, weight_unit, dimension_unit, dimensions_at_variant_level,
      product_images(image_url, sort_order),
      product_options(
        id, name, has_images,
        product_option_values(id, value)
      ),
      product_variants(
        id, price, special_price, weight, length, width, height, stock, sku,
        weight_unit, dimension_unit,
        variant_options(
          product_option_values(value, product_options(name))
        ),
        variant_images(image_url, sort_order)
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
  special_price?: number | null;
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
  if (patch.special_price !== undefined) {
    const v = patch.special_price;
    updates.special_price = v === null ? null : Number(v);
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
    updates.price = price;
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

// ── Bulk price update ────────────────────────────────────────────────────────

export type PriceTarget = "price" | "special_price" | "both";

export interface BulkPriceUpdateInput {
  productIds: number[];
  percentage: number;
  target: PriceTarget;
  charmRounding: boolean;
}

function applyPercentage(current: number, percentage: number, charmRounding: boolean): number {
  const raw = current * (1 + percentage / 100);
  const rounded = Math.max(0, charmRounding ? charmRound(raw) : Math.round(raw * 100) / 100);
  return rounded;
}

export async function bulkUpdatePrices(input: BulkPriceUpdateInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const { productIds, percentage, target, charmRounding } = input;

  if (!productIds.length) return { error: "No products selected" };
  if (!Number.isFinite(percentage)) return { error: "Invalid percentage" };

  let updatedProducts = 0;
  let updatedVariants = 0;

  // Update product-level prices
  for (const id of productIds) {
    const { data: product, error: fetchErr } = await admin
      .from("products")
      .select("price, special_price")
      .eq("id", id)
      .single();

    if (fetchErr || !product) continue;

    const patch: Record<string, number | null> = {};

    if (target === "price" || target === "both") {
      if (product.price != null) {
        patch.price = applyPercentage(product.price, percentage, charmRounding);
      }
    }
    if (target === "special_price" || target === "both") {
      const base = product.special_price ?? product.price;
      if (base != null) {
        patch.special_price = applyPercentage(base, percentage, charmRounding);
      }
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await admin.from("products").update(patch).eq("id", id);
      if (!error) updatedProducts++;
    }
  }

  // Update variant-level prices
  const { data: variants } = await admin
    .from("product_variants")
    .select("id, price, special_price")
    .in("product_id", productIds);

  for (const v of variants ?? []) {
    const patch: Record<string, number | null> = {};

    if (target === "price" || target === "both") {
      patch.price = applyPercentage(v.price, percentage, charmRounding);
    }
    if (target === "special_price" || target === "both") {
      const base = v.special_price ?? v.price;
      patch.special_price = applyPercentage(base, percentage, charmRounding);
    }

    const { error } = await admin.from("product_variants").update(patch).eq("id", v.id);
    if (!error) updatedVariants++;
  }

  return { updatedProducts, updatedVariants };
}

/** Publish a product's Instagram card as a live Instagram post via the
 * Content Publishing API. Flow: render card PNG → upload to public Supabase
 * storage → create IG media container → publish it. */
export async function postToInstagram(productId: number) {
  await requireAdmin();

  const { getInstagramAccessToken } = await import("@/lib/instagram");
  let instagram: { accessToken: string; igUserId: string };
  try {
    instagram = await getInstagramAccessToken();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Instagram not authorized." };
  }

  const { renderInstagramCardPng, buildInstagramCaption, INSTAGRAM_API } = await import("@/lib/instagram-card");

  const { png, product } = await renderInstagramCardPng(productId);

  const admin = createAdminClient();
  const filePath = `instagram-posts/${productId}-${Date.now()}.png`;
  const { error: uploadError } = await admin.storage
    .from("images")
    .upload(filePath, png, { contentType: "image/png", upsert: false });
  if (uploadError) return { error: `Failed to upload card image: ${uploadError.message}` };
  const { data: urlData } = admin.storage.from("images").getPublicUrl(filePath);

  const createRes = await fetch(`${INSTAGRAM_API}/${instagram.igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      image_url: urlData.publicUrl,
      caption: buildInstagramCaption(product),
      access_token: instagram.accessToken,
    }),
  });
  const created = (await createRes.json()) as { id?: string; error?: { message?: string } };
  if (!createRes.ok || !created.id) {
    return { error: `Instagram rejected the image: ${created?.error?.message ?? JSON.stringify(created)}` };
  }

  const publishRes = await fetch(`${INSTAGRAM_API}/${instagram.igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: created.id, access_token: instagram.accessToken }),
  });
  const published = (await publishRes.json()) as { id?: string; error?: { message?: string } };
  if (!publishRes.ok) {
    return { error: `Instagram failed to publish: ${published?.error?.message ?? JSON.stringify(published)}` };
  }

  return { success: true, mediaId: published.id };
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
