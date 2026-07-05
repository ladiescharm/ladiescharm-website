"use server";

import type { Category, Product, ProductVariant } from "@/lib/types";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import slugify from "slugify";

// ── Type helpers ──────────────────────────────────────────────────────────────

export interface OptionInput {
  name: string;
  hasImages: boolean;
  values: OptionValueInput[];
}

export interface OptionValueInput {
  value: string;
  imageUrls: string[];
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
  dimension_unit: 'cm' | 'm' | 'mm';
  stock: ProductVariant["stock"];
  sku: ProductVariant["sku"];
}

export interface ProductFieldsInput {
  name: Product["name"];
  slug?: Product["slug"];
  categoryId: Product["category_id"];
  productDescription: Product["product_description"];
  highlights: string;
  tags: string[];
  isFeatured: boolean;
  isNew: boolean;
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
  dimensionUnit: 'cm' | 'm' | 'mm';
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

// ── Auth guard ────────────────────────────────────────────────────────────────

export async function requireAdmin() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    redirect("/");
  }
  return user;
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
      is_featured: input.isFeatured,
      is_new: input.isNew,
      price: input.price ?? 0,
      special_price: input.specialPrice ?? null,
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.stock ?? 0,
      sku: input.sku?.trim() || null,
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

      // Insert images for this value
      if (val.imageUrls.length > 0) {
        const images = val.imageUrls.map((url, i) => ({
          option_value_id: valueRow.id,
          image_url: url,
          sort_order: i,
        }));
        const { error: imgError } = await admin.from("option_value_images").insert(images);
        if (imgError) return { error: imgError.message };
      }
    }
  }

  // 3. Insert variants and variant_options
  for (const variant of input.variants) {
    const { data: variantRow, error: variantError } = await admin
      .from("product_variants")
      .insert({
        product_id: productId,
        price: variant.price ?? input.price ?? 0,
        special_price: variant.specialPrice ?? input.specialPrice ?? null,
        weight: variant.weight ?? input.weight ?? null,
        length: variant.length ?? input.length ?? null,
        width: variant.width ?? input.width ?? null,
        height: variant.height ?? input.height ?? null,
        stock: variant.stock ?? input.stock ?? 0,
        sku: variant.sku || input.sku || "",
        availability: (variant.stock ?? input.stock ?? 0) > 0,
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
      is_featured: input.isFeatured,
      is_new: input.isNew,
      price: input.price ?? 0,
      special_price: input.specialPrice ?? null,
      weight: input.weight ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      stock: input.stock ?? 0,
      sku: input.sku?.trim() || null,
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

  const existingUrlSet = new Set((existingImageRows ?? []).map(row => row.image_url));
  const newImageUrls = input.productImages.filter(url => Boolean(url) && !existingUrlSet.has(url));

  if (newImageUrls.length > 0) {
    const { data: remainingRows } = await admin
      .from("product_images")
      .select("id", { count: "exact" })
      .eq("product_id", input.productId);
    const startOrder = remainingRows?.length ?? 0;

    const rowsToInsert = newImageUrls.map((imageUrl, index) => ({
      product_id: input.productId,
      image_url: imageUrl,
      sort_order: startOrder + index,
    }));
    const { error: insertImgError } = await admin.from("product_images").insert(rowsToInsert);
    if (insertImgError) return { error: insertImgError.message };
  }

  // 3. Reconcile options + values. Simplest safe approach: wipe the
  // existing option tree for this product and rebuild it, since option
  // structure changes (renaming an option, adding/removing values) don't
  // map cleanly onto stable ids from the client. Variant rows themselves
  // are NOT touched here — only the option/value definitions and their
  // images. variant_options join rows get rebuilt in step 4 once we know
  // the new option_value_id for every value.
  const { data: existingOptionRows } = await admin
    .from("product_options")
    .select("id")
    .eq("product_id", input.productId);

  const existingOptionIds = (existingOptionRows ?? []).map(row => row.id);
  if (existingOptionIds.length > 0) {
    // option_option_values and option_value_images cascade via FK in most
    // schemas, but delete explicitly in case cascade isn't configured.
    const { data: valueRows } = await admin
      .from("product_option_values")
      .select("id")
      .in("option_id", existingOptionIds);
    const valueIds = (valueRows ?? []).map(row => row.id);

    if (valueIds.length > 0) {
      await admin.from("option_value_images").delete().in("option_value_id", valueIds);
      await admin.from("variant_options").delete().in("option_value_id", valueIds);
      await admin.from("product_option_values").delete().in("id", valueIds);
    }
    await admin.from("product_options").delete().in("id", existingOptionIds);
  }

  const optionValueIdMap: Record<string, Record<string, number>> = {};

  for (const opt of input.options) {
    const { data: optionRow, error: optionError } = await admin
      .from("product_options")
      .insert({ product_id: input.productId, name: opt.name, has_images: opt.hasImages })
      .select("id")
      .single();

    if (optionError || !optionRow) {
      return { error: optionError?.message ?? "Failed to update option" };
    }

    optionValueIdMap[opt.name] = {};

    for (const val of opt.values) {
      const { data: valueRow, error: valueError } = await admin
        .from("product_option_values")
        .insert({ option_id: optionRow.id, value: val.value })
        .select("id")
        .single();

      if (valueError || !valueRow) {
        return { error: valueError?.message ?? "Failed to update option value" };
      }

      optionValueIdMap[opt.name][val.value] = valueRow.id;

      if (val.imageUrls.length > 0) {
        const images = val.imageUrls.map((url, i) => ({
          option_value_id: valueRow.id,
          image_url: url,
          sort_order: i,
        }));
        const { error: imgError } = await admin.from("option_value_images").insert(images);
        if (imgError) return { error: imgError.message };
      }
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

    const undeletable = variantIdsToDelete.filter(id => referencedIds.has(id));
    if (undeletable.length > 0) {
      await admin.from("product_variants").update({ availability: false }).in("id", undeletable);
    }
  }

  if (deletableVariantIds.length > 0) {
    await admin.from("variant_options").delete().in("variant_id", deletableVariantIds);
    const { error: deleteVariantError } = await admin.from("product_variants").delete().in("id", deletableVariantIds);
    if (deleteVariantError) return { error: deleteVariantError.message };
  }

  for (const variant of input.variants) {
    const variantPayload = {
      product_id: input.productId,
      price: variant.price ?? input.price ?? 0,
      special_price: variant.specialPrice ?? input.specialPrice ?? null,
      weight: variant.weight ?? input.weight ?? null,
      length: variant.length ?? input.length ?? null,
      width: variant.width ?? input.width ?? null,
      height: variant.height ?? input.height ?? null,
      stock: variant.stock ?? input.stock ?? 0,
      sku: variant.sku || input.sku || "",
      availability: (variant.stock ?? input.stock ?? 0) > 0,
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

  const { error } = await admin.from("products").delete().eq("id", productId);
  if (error) return { error: error.message };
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
      is_featured, is_new, price, special_price, weight, length, width, height,
      stock, sku, weight_unit, dimension_unit, dimensions_at_variant_level,
      product_images(image_url, sort_order),
      product_options(
        id, name, has_images,
        product_option_values(id, value, option_value_images(image_url, sort_order))
      ),
      product_variants(
        id, price, special_price, weight, length, width, height, stock, sku,
        weight_unit, dimension_unit,
        variant_options(
          product_option_values(value, product_options(name))
        )
      )
    `)
    .eq("id", productId)
    .single();

  if (error || !product) return { error: error?.message ?? "Product not found" };

  return { product };
}

// ── Get all products (for listing) ───────────────────────────────────────────

export async function getAdminProducts() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("products")
    .select(`
      id, name, slug, is_featured, is_new, created_at, category_id, sku,
      categories(name),
      product_variants(price, special_price, stock, sku),
      product_images(image_url, sort_order)
    `)
    .order("created_at", { ascending: false });

  if (error) return { error: error.message, products: [] };
  return { products: data ?? [] };
}

// ── Get all categories (for dropdown) ────────────────────────────────────────

export async function getAdminCategories() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("categories")
    .select("id, name, parent_id")
    .order("name");
  return data ?? [];
}

// ── Category Actions ──────────────────────────────────────────────────────────

export interface CreateCategoryInput {
  name: Category["name"];
  slug?: Category["slug"];
  description: Category["description"];
  imageUrl?: Category["image_url"];
  parentId?: Category["parent_id"];
  sortOrder?: Category["sort_order"];
}

export async function createCategory(input: CreateCategoryInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const slug = input.slug?.trim() || slugify(input.name, { lower: true, strict: true });

  const { data, error } = await admin
    .from("categories")
    .insert({
      name: input.name,
      slug,
      description: input.description || null,
      image_url: input.imageUrl || null,
      parent_id: input.parentId || null,
      sort_order: input.sortOrder || 0,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: error?.message ?? "Failed to create category" };
  }

  return { categoryId: data.id };
}

export async function getAdminCategoriesDetailed() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("categories")
    .select(`
      id, name, slug, description, sort_order, image_url, created_at,
      parent:categories!parent_id(id, name)
    `)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) return { error: error.message, categories: [] };

  // Product counts per category aren't part of the join above (products →
  // categories is one-directional), so pull them separately and merge.
  const { data: productRows } = await admin.from("products").select("category_id");
  const countByCategory = new Map<number, number>();
  for (const row of productRows ?? []) {
    if (row.category_id == null) continue;
    countByCategory.set(row.category_id, (countByCategory.get(row.category_id) ?? 0) + 1);
  }

  const categoriesWithCounts = (data ?? []).map(category => ({
    ...category,
    product_count: countByCategory.get(category.id) ?? 0,
  }));

  return { categories: categoriesWithCounts };
}

export async function deleteCategory(categoryId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { count: productCount } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("category_id", categoryId);

  if ((productCount ?? 0) > 0) {
    return { error: "This category still has products in it. Move or delete those products first." };
  }

  const { count: childCount } = await admin
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("parent_id", categoryId);

  if ((childCount ?? 0) > 0) {
    return { error: "This category has subcategories. Delete or reassign those first." };
  }

  const { error } = await admin.from("categories").delete().eq("id", categoryId);
  if (error) return { error: error.message };
  return { success: true };
}

// ── Dashboard Data ────────────────────────────────────────────────────────────

export async function getDashboardData() {
  await requireAdmin();
  const admin = createAdminClient();

  const now = new Date();
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

  const [
    { count: totalProducts },
    { count: totalCategories },
    { data: allOrders },
    { data: thisMonthOrders },
    { data: lastMonthOrders },
    { data: recentOrders },
    { data: ordersByStatus },
  ] = await Promise.all([
    admin.from("products").select("id", { count: "exact", head: true }),
    admin.from("categories").select("id", { count: "exact", head: true }),
    admin.from("orders").select("total, status, payment_status, created_at"),
    admin.from("orders").select("total").gte("created_at", startOfThisMonth),
    admin.from("orders").select("total").gte("created_at", startOfLastMonth).lt("created_at", startOfThisMonth),
    admin.from("orders")
      .select("id, order_number, shipping_name, total, status, payment_method, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    admin.from("orders").select("status"),
  ]);

  const totalRevenue = (allOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const thisMonthRevenue = (thisMonthOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const lastMonthRevenue = (lastMonthOrders ?? []).reduce((sum, o) => sum + o.total, 0);
  const revenueGrowth = lastMonthRevenue > 0
    ? ((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100
    : null;

  const pendingOrders = (ordersByStatus ?? []).filter(o => o.status === "pending").length;
  const confirmedOrders = (ordersByStatus ?? []).filter(o => o.status === "confirmed").length;
  const shippedOrders = (ordersByStatus ?? []).filter(o => o.status === "shipped").length;
  const deliveredOrders = (ordersByStatus ?? []).filter(o => o.status === "delivered").length;
  const cancelledOrders = (ordersByStatus ?? []).filter(o => o.status === "cancelled").length;

  return {
    totalProducts: totalProducts ?? 0,
    totalCategories: totalCategories ?? 0,
    totalOrders: (allOrders ?? []).length,
    totalRevenue,
    thisMonthRevenue,
    lastMonthRevenue,
    revenueGrowth,
    pendingOrders,
    confirmedOrders,
    shippedOrders,
    deliveredOrders,
    cancelledOrders,
    recentOrders: recentOrders ?? [],
  };
}

// ── Image Upload ──────────────────────────────────────────────────────────────

export async function uploadImage(formData: FormData) {
  await requireAdmin();
  const file = formData.get("file") as File | null;
  if (!file) return { error: "No file provided" };

  const admin = createAdminClient();
  const fileExt = file.name.split('.').pop();
  const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
  const filePath = `categories/${fileName}`;

  const { error } = await admin.storage.from("images").upload(filePath, file);
  if (error) return { error: error.message };

  const { data } = admin.storage.from("images").getPublicUrl(filePath);
  return { url: data.publicUrl };
}