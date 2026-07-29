"use server";

import type { Category } from "@/lib/types";
import { createAdminClient } from "@/utils/supabase/admin";
import slugify from "slugify";
import { requireAdmin } from "../actions";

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
  hidden?: Category["hidden"];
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
      hidden: input.hidden ?? false,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: error?.message ?? "Failed to create category" };
  }

  return { categoryId: data.id };
}

export interface UpdateCategoryInput extends CreateCategoryInput {
  categoryId: number;
}

export async function updateCategory(input: UpdateCategoryInput) {
  await requireAdmin();
  const admin = createAdminClient();

  const slug = input.slug?.trim() || slugify(input.name, { lower: true, strict: true });

  const { error } = await admin
    .from("categories")
    .update({
      name: input.name,
      slug,
      description: input.description || null,
      image_url: input.imageUrl || null,
      parent_id: input.parentId || null,
      sort_order: input.sortOrder || 0,
      hidden: input.hidden ?? false,
    })
    .eq("id", input.categoryId);

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function toggleCategoryHidden(categoryId: number, hidden: boolean) {
  await requireAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("categories")
    .update({ hidden })
    .eq("id", categoryId);

  if (error) return { error: error.message };
  return { success: true };
}

export async function getAdminCategoryForEdit(categoryId: number) {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: category, error } = await admin
    .from("categories")
    .select("*")
    .eq("id", categoryId)
    .single();

  if (error || !category) return { error: error?.message ?? "Category not found" };

  return { category };
}

export async function getAdminCategoriesDetailed() {
  await requireAdmin();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("categories")
    .select(`
      id, name, slug, description, sort_order, image_url, hidden, created_at,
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