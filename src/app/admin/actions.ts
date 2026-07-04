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

export interface CreateProductInput {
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

// ── Auth guard ────────────────────────────────────────────────────────────────

async function requireAdmin() {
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

// ── Get all products (for listing) ───────────────────────────────────────────

export async function getAdminProducts() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("products")
    .select(`
      id, name, slug, is_featured, is_new, created_at, category_id,
      categories(name),
      product_variants(price, special_price, stock)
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
      id, name, slug, description, sort_order,
      parent:categories!parent_id(name)
    `)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) return { error: error.message, categories: [] };
  return { categories: data ?? [] };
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