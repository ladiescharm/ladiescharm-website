import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { PRODUCT_SELECT, mapProduct, type DbProduct } from "@/lib/data/products";
import { getLiveStoreSale } from "@/app/actions/coupons";
import { getSaleUnitPrice } from "@/lib/item-pricing";
import { searchProducts, type ProductSuggestion } from "@/lib/search";
import type { Product } from "@/lib/types";

const CACHE_TTL_MS = 60_000;

interface CachedSearchCatalog {
  products: Product[];
  parentCategoryNameById: Map<number, string>;
  descendantIdsBySlug: Map<string, Set<number>>;
  salePercent: number;
  expiresAt: number;
}

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
}

let cachedCatalog: CachedSearchCatalog | null = null;
let inFlightPromise: Promise<CachedSearchCatalog> | null = null;

async function loadSearchCatalog(): Promise<CachedSearchCatalog> {
  const admin = createAdminClient();
  const [productsRes, categoriesRes, storeSale] = await Promise.all([
    admin.from("products").select(PRODUCT_SELECT).eq("hidden", false),
    admin
      .from("categories")
      .select("id, name, slug, parent_id")
      .eq("hidden", false)
      .order("sort_order", { ascending: true }),
    getLiveStoreSale(),
  ]);

  if (productsRes.error) {
    console.error("[/api/search] products load error:", productsRes.error.message);
  }
  if (categoriesRes.error) {
    console.error("[/api/search] categories load error:", categoriesRes.error.message);
  }

  const products = ((productsRes.data ?? []) as unknown as DbProduct[]).map(mapProduct);
  const categories = (categoriesRes.data ?? []) as CategoryRow[];

  const catById = new Map<number, CategoryRow>();
  const childrenByParent = new Map<number, number[]>();

  for (const cat of categories) {
    catById.set(cat.id, cat);
    if (cat.parent_id != null) {
      const siblings = childrenByParent.get(cat.parent_id) ?? [];
      siblings.push(cat.id);
      childrenByParent.set(cat.parent_id, siblings);
    }
  }

  const parentCategoryNameById = new Map<number, string>();
  const descendantIdsBySlug = new Map<string, Set<number>>();

  for (const cat of categories) {
    if (cat.parent_id != null) {
      const parent = catById.get(cat.parent_id);
      if (parent) {
        parentCategoryNameById.set(cat.id, parent.name);
      }
    }

    if (cat.slug) {
      const ids = new Set<number>([cat.id]);
      const queue = [cat.id];
      while (queue.length > 0) {
        const currentId = queue.shift()!;
        for (const childId of childrenByParent.get(currentId) ?? []) {
          if (!ids.has(childId)) {
            ids.add(childId);
            queue.push(childId);
          }
        }
      }
      descendantIdsBySlug.set(cat.slug, ids);
    }
  }

  return {
    products,
    parentCategoryNameById,
    descendantIdsBySlug,
    salePercent: storeSale?.discountPercent ?? 0,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
}

async function getSearchCatalog(): Promise<CachedSearchCatalog> {
  if (cachedCatalog && cachedCatalog.expiresAt > Date.now()) {
    return cachedCatalog;
  }
  if (!inFlightPromise) {
    inFlightPromise = loadSearchCatalog()
      .then((catalog) => {
        cachedCatalog = catalog;
        return catalog;
      })
      .finally(() => {
        inFlightPromise = null;
      });
  }
  return inFlightPromise;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const rawCategory = (url.searchParams.get("category") ?? "").trim();
  const category = rawCategory && rawCategory !== "all" ? rawCategory : null;
  const limit = Math.min(
    Math.max(parseInt(url.searchParams.get("limit") ?? "6", 10) || 6, 1),
    10
  );

  if (!q) {
    return NextResponse.json({ suggestions: [], total: 0 });
  }

  const catalog = await getSearchCatalog();
  const scopedIds = category ? (catalog.descendantIdsBySlug.get(category) ?? null) : null;
  const scopedProducts = scopedIds
    ? catalog.products.filter(
        (p) => p.category_id != null && scopedIds.has(p.category_id)
      )
    : catalog.products;

  const inStockProducts = scopedProducts.filter((p) => p.inStock);
  const matched = searchProducts(inStockProducts, q, catalog.parentCategoryNameById);

  const suggestions: ProductSuggestion[] = matched.slice(0, limit).map((p) => {
    const image =
      p.images[0] ?? p.variants.find((v) => v.images.length > 0)?.images[0] ?? null;
    const candidateSale =
      catalog.salePercent > 0 ? getSaleUnitPrice(p.price, catalog.salePercent) : null;
    const salePrice =
      candidateSale != null && candidateSale < p.price ? candidateSale : null;

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      price: p.price,
      salePrice,
      image,
      categoryName: p.categoryName ?? null,
    };
  });

  return NextResponse.json(
    { suggestions, total: matched.length },
    {
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    }
  );
}
