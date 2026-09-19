import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { Category, CategoryWithSubs } from "@/lib/types";

// The main-page "Shop by Category" cards render these four categories locally
// from public/categories/ instead of hitting Supabase storage at request
// time. Only the categories with local files are remapped; the rest keep
// their DB image (or null).
const LOCAL_IMAGE = {
  beads: "/categories/beads.png",
  jewelry: "/categories/jewelry.png",
  handmade: "/categories/handmade.png",
  "jewelry-making-findings": "/categories/jewelry-making-findings.png",
} as Record<string, string>;

function withLocalImage(cat: Category): Category {
  return LOCAL_IMAGE[cat.slug] ? { ...cat, image_url: LOCAL_IMAGE[cat.slug] } : cat;
}

/** Every visible category in one query. The tree, the top-level list and the
 *  flat list are all derived from this client-side instead of one query per
 *  node. */
async function fetchVisibleCategories(): Promise<Category[]> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("hidden", false)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Error fetching categories:", error);
    return [];
  }
  return (data as Category[]) ?? [];
}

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
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("parent_id", parentId)
    .eq("hidden", false)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Error fetching subcategories:", error);
    return [];
  }
  return data as Category[];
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
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("slug", slug)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching category by slug:", error);
    return undefined;
  }
  return data ? (data as Category) : undefined;
}

export async function getAllCategorySlugs(): Promise<string[]> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  
  const { data, error } = await supabase
    .from("categories")
    .select("slug")
    .not("slug", "is", null)
    .eq("hidden", false);

  if (error) {
    console.error("Error fetching all category slugs:", error);
    return [];
  }
  return data.map((c) => c.slug);
}
