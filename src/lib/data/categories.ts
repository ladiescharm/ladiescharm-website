import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { Category, CategoryWithSubs } from "@/lib/types";

export async function getTopCategories(): Promise<Category[]> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .is("parent_id", null)
    .neq("slug", "uncategorized")
    .eq("hidden", false)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Error fetching top categories:", error);
    return [];
  }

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

  return (data as Category[]).map((cat) =>
    LOCAL_IMAGE[cat.slug] ? { ...cat, image_url: LOCAL_IMAGE[cat.slug] } : cat
  );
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

/** Recursively attach children to a category so the header/sidebar can
 *  render nested submenus for any category that is itself a parent. */
export async function buildCategoryWithSubs(cat: Category): Promise<CategoryWithSubs> {
  const subs = await getSubcategories(cat.id);
  const subsWithChildren = await Promise.all(subs.map(buildCategoryWithSubs));
  return { ...cat, subs: subsWithChildren };
}

export async function getCategoryTree(): Promise<CategoryWithSubs[]> {
  const top = await getTopCategories();
  return Promise.all(top.map(buildCategoryWithSubs));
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
