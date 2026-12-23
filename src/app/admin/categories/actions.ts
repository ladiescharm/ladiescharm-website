"use server";

import type { Category } from "@/lib/types";
import { revalidatePath, revalidateTag } from "next/cache";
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

  const nameById = new Map((data ?? []).map(c => [c.id, String(c.name)]));
  return (data ?? []).map(c => ({
    id: c.id,
    name: c.name,
    parent: c.parent_id != null
      ? { id: c.parent_id, name: nameById.get(c.parent_id) ?? "" }
      : null,
  }));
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

  revalidateTag("categories", { expire: 0 });
  revalidatePath("/", "layout");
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

  revalidateTag("categories", { expire: 0 });
  revalidatePath("/", "layout");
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
      id, name, slug, description, sort_order, image_url, hidden, created_at, parent_id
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

  // Parent name lookup is resolved manually rather than via a PostgREST
  // embed (`categories!parent_id(...)`), since self-referencing embeds on
  // the same table are unreliable — they can come back as an array or
  // null instead of a single row, depending on the FK direction PostgREST
  // infers. A plain id → name map avoids that ambiguity entirely.
  const nameById = new Map<number, string>();
  for (const c of data ?? []) {
    nameById.set(c.id, c.name);
  }

  const categoriesWithCounts = (data ?? []).map(category => ({
    ...category,
    product_count: countByCategory.get(category.id) ?? 0,
    parent: category.parent_id != null
      ? { id: category.parent_id, name: nameById.get(category.parent_id) ?? "—" }
      : null,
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
  revalidateTag("categories", { expire: 0 });
  revalidatePath("/", "layout");
  return { success: true };
}
// ── Inline cell updates (data grid) ──────────────────────────────────────────

export interface CategoryCellPatch {
  name?: string;
  sort_order?: number;
  hidden?: boolean;
}

export async function updateCategoryCells(categoryId: number, patch: CategoryCellPatch) {
  await requireAdmin();
  const admin = createAdminClient();

  const updates: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { error: "Name can't be empty" };
    updates.name = name;
    updates.slug = slugify(name, { lower: true, strict: true });
  }
  if (patch.sort_order !== undefined) {
    const sort = Math.trunc(Number(patch.sort_order));
    if (!Number.isFinite(sort)) return { error: "Invalid sort order" };
    updates.sort_order = sort;
  }
  if (patch.hidden !== undefined) updates.hidden = patch.hidden;

  if (Object.keys(updates).length === 0) return { success: true };

  const { error } = await admin.from("categories").update(updates).eq("id", categoryId);
  if (error) return { error: error.message };
  revalidateTag("categories", { expire: 0 });
  revalidatePath("/", "layout");
  return { success: true };
}
