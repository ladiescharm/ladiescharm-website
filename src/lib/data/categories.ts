import { cache } from "react";
import { createAdminClient } from "@/utils/supabase/admin";
import { unstable_cache } from "next/cache";
import { Category, CategoryWithSubs } from "@/lib/types";

// The main-page "Shop by Category" cards render these four categories locally
// from public/categories/ instead of hitting Supabase storage at request
// time. Only the categories with local files are remapped; the rest keep
// their DB image (or null).
const LOCAL_IMAGE = {
  beads: "/categories/beads.webp",
  jewelry: "/categories/jewelry.webp",
  handmade: "/categories/handmade.webp",
  "jewelry-making-findings": "/categories/jewelry-making-findings.webp",
} as Record<string, string>;

function withLocalImage(cat: Category): Category {
  return LOCAL_IMAGE[cat.slug] ? { ...cat, image_url: LOCAL_IMAGE[cat.slug] } : cat;
}

const getCachedVisibleCategories = unstable_cache(
  async (): Promise<Category[]> => {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("categories")
      .select("*")
      .eq("hidden", false)
      .order("sort_order", { ascending: true });

    if (error) {
      console.error("Error fetching categories:", error);
      return [];
    }
    return (data as Category[]) ?? [];
  },
  ["visible-categories"],
  { tags: ["categories"], revalidate: 300 }
);

/** Every visible category in one cached query. The tree, the top-level list
 *  and the flat list are all derived from this instead of one query per node. */
const fetchVisibleCategories = cache(getCachedVisibleCategories);

export async function getTopCategories(): Promise<Category[]> {
  const cats = await fetchVisibleCategories();
  return cats
    .filter((cat) => cat.parent_id === null && cat.slug !== "uncategorized")
    .map(withLocalImage);
}

/** Flat list of visible categories (id, name, slug, parent_id) for views that
 *  only need to look one up, e.g. product breadcrumbs. */
export async function getAllCategories(): Promise<Category[]> {
  return (await fetchVisibleCategories()).map(withLocalImage);
}

export async function getSubcategories(parentId: number): Promise<Category[]> {
  return (await fetchVisibleCategories()).filter((cat) => cat.parent_id === parentId);
}

/** Build the full category tree from a single query so the header/sidebar can
 *  render nested submenus without a round trip per category node. */
export async function getCategoryTree(): Promise<CategoryWithSubs[]> {
  const cats = await fetchVisibleCategories();
  const byId = new Map<number, CategoryWithSubs>();
  for (const cat of cats) byId.set(cat.id, { ...cat, subs: [] });

  const roots: CategoryWithSubs[] = [];
  for (const node of byId.values()) {
    if (node.parent_id === null) {
      roots.push(node);
      continue;
    }
    const parent = byId.get(node.parent_id);
    if (parent) parent.subs.push(node);
    // else: child of a hidden/missing parent — dropped, same as before.
  }

  return roots
    .filter((cat) => cat.slug !== "uncategorized")
    .map((cat) => ({ ...withLocalImage(cat), subs: cat.subs }));
}

export async function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  return (await fetchVisibleCategories()).find((cat) => cat.slug === slug);
}

export async function getAllCategorySlugs(): Promise<string[]> {
  const cats = await fetchVisibleCategories();
  return cats.map((c) => c.slug).filter((s): s is string => Boolean(s));
}
