import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ui/ProductCard";
import {
  getCategoryBySlug,
  getSubcategories,
  getTopCategories,
} from "@/lib/data/categories";
import { getProductsByCategory, getAllProducts } from "@/lib/data/products";
import { CategorySortDropdown } from "@/components/category/CategorySortDropdown";
import { CategorySearchBar } from "@/components/category/CategorySearchBar";
import { CustomOrderBanner } from "@/components/custom-order/CustomOrderBanner";
import type { Metadata } from "next";
import type { Product, Category } from "@/lib/types";
import { ChevronRight, SearchX, Grid } from "lucide-react";
import MiniSearch from "minisearch";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; sort?: string }>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;

  if (slug === "all") {
    return {
      title: "All Products",
      description: "Browse our entire collection of products.",
    };
  }

  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category Not Found" };
  return {
    title: category.name,
    description: category.description,
  };
}

// ── Synonym map for jewelry search ──────────────────────────────────────────
const synonymMap: Record<string, string[]> = {
  clasps: ["clasps", "locks", "locksters"],
  locks: ["clasps", "locks", "locksters"],
  locksters: ["clasps", "locks", "locksters"],
};

function searchProducts(products: Product[], query: string): Product[] {
  if (!query.trim()) return products;

  const miniSearch = new MiniSearch({
    idField: "id",
    fields: ["name", "product_description", "categorySlug", "tagsString"],
    storeFields: ["id"],
  });

  const indexed = products.map((p) => ({
    id: p.id,
    name: p.name,
    product_description: p.product_description ?? "",
    categorySlug: p.categorySlug ?? "",
    tagsString: p.tags?.join(" ") ?? "",
  }));

  miniSearch.addAll(indexed);

  const terms = query.toLowerCase().split(/\s+/);
  const expandedQuery = terms
    .flatMap((term) => synonymMap[term] ?? [term])
    .join(" ");

  const results = miniSearch.search(expandedQuery, {
    combineWith: "OR",
    fuzzy: (term) => (term.length > 3 ? 0.2 : false),
    prefix: true,
  });

  const resultIds = new Set(results.map((r) => r.id));
  return products.filter((p) => resultIds.has(p.id));
}

type SortKey = "relevance" | "price_asc" | "price_desc" | "rating_desc" | "popularity_desc" | "stock_desc";

function sortProducts(products: Product[], sort: SortKey): Product[] {
  const clone = [...products];
  switch (sort) {
    case "price_asc":
      return clone.sort((a, b) => a.price - b.price);
    case "price_desc":
      return clone.sort((a, b) => b.price - a.price);
    case "rating_desc":
      return clone.sort((a, b) => b.average_rating - a.average_rating);
    case "popularity_desc":
      return clone.sort((a, b) => b.sales_count - a.sales_count);
    case "stock_desc":
      return clone.sort((a, b) => b.stockQuantity - a.stockQuantity);
    default:
      return clone;
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const { q: query, sort } = await searchParams;
  const isAllProducts = slug === "all";

  // 1. Handle "all" slug virtually or fetch specific category
  let category = isAllProducts
    ? { id: -1, name: "All Products", description: "Browse our entire collection.", parent_id: null, slug: "all" }
    : await getCategoryBySlug(slug);

  if (!category) {
    notFound();
  }

  // Hidden categories are excluded from menus/listings; treat direct URL
  // access the same way as a nonexistent category rather than exposing it.
  if (!isAllProducts && (category as Category).hidden) {
    notFound();
  }

  // 2. Fetch Products based on scope
  let products: Product[] = [];
  if (isAllProducts) {
    products = await getAllProducts();
  } else {
    const isTopLevel = category.parent_id === null;
    if (isTopLevel) {
      const subcats = await getSubcategories(category.id);
      const allCategoryIds = [category.id, ...subcats.map((s) => s.id)];
      const productPromises = allCategoryIds.map((id) => getProductsByCategory(id));
      const productsArrays = await Promise.all(productPromises);
      products = productsArrays.flat();
    } else {
      products = await getProductsByCategory(category.id);
    }
  }

  // Deduplicate & restrict to in-stock items
  products = Array.from(new Map(products.map((p) => [p.id, p])).values());
  products = products.filter((p) => p.inStock);

  // 3. Apply search (MiniSearch)
  const filteredProducts = query ? searchProducts(products, query) : products;

  // 4. Apply sort
  const sortedProducts = sortProducts(filteredProducts, (sort as SortKey) ?? "relevance");

  // 5. Handle Sidebar and Breadcrumbs navigation data
  const isTopLevel = category.parent_id === null;

  let parentCategory = null;
  if (!isAllProducts && category.parent_id) {
    const topCats = await getTopCategories();
    parentCategory = topCats.find((c) => c.id === category.parent_id) || null;
  }

  const subcategories = isTopLevel && !isAllProducts ? await getSubcategories(category.id) : [];
  const siblingCategories =
    !isTopLevel && category.parent_id ? await getSubcategories(category.parent_id) : [];

  const allTopCategories = await getTopCategories();
  const categoriesWithSubs = await Promise.all(
    allTopCategories.map(async (cat) => ({
      ...cat,
      subs: await getSubcategories(cat.id),
    }))
  );

  return (
    <div className="min-h-screen bg-ivory">
      {/* Breadcrumb */}
      <div className="bg-champagne/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-rose-petal transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3" />
            {parentCategory && (
              <>
                <Link
                  href={`/category/${parentCategory.slug}`}
                  className="hover:text-rose-petal transition-colors"
                >
                  {parentCategory.name}
                </Link>
                <ChevronRight className="w-3 h-3" />
              </>
            )}
            <span className="text-charcoal font-medium">{category.name}</span>
            {query && (
              <>
                <ChevronRight className="w-3 h-3" />
                <span className="text-charcoal/60 italic">&ldquo;{query}&rdquo;</span>
              </>
            )}
          </nav>
        </div>
      </div>

      {/* Category Header */}
      <div className="bg-linear-to-r from-blush via-champagne to-blush">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 text-center">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            {query ? `Search results in ${category.name}` : category.name}
          </h1>
          {query ? (
            <p className="mt-3 text-charcoal/70 max-w-lg mx-auto">
              Showing results for <span className="font-medium text-charcoal">&ldquo;{query}&rdquo;</span>
            </p>
          ) : (
            <p className="mt-3 text-charcoal/70 max-w-lg mx-auto">
              {category.description}
            </p>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar: All Categories Tree View */}
          <aside className="lg:w-64 shrink-0">
            <div className="sticky top-3 lg:top-3 space-y-4 bg-white p-5 rounded-2xl border border-border/60 shadow-2xs">
              <div className="flex items-center justify-between border-b border-border/50 pb-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5">
                  <Grid className="w-3.5 h-3.5 text-rose-petal" />
                  All Categories
                </h3>
                <Link
                  href="/category/all"
                  className={`text-xs px-2 py-0.5 rounded-md transition-colors ${
                    isAllProducts
                      ? "bg-rose-petal/10 text-rose-petal font-medium"
                      : "text-muted-foreground hover:text-charcoal"
                  }`}
                >
                  View All
                </Link>
              </div>

              <div className="space-y-3 max-h-[75vh] overflow-y-auto pr-1 scrollbar-thin">
                {categoriesWithSubs.map((cat) => {
                  const isMainActive = !isAllProducts && (cat.slug === slug || cat.id === category.parent_id);
                  const subs = cat.subs || [];

                  return (
                    <div key={cat.id} className="space-y-1">
                      <Link
                        href={`/category/${cat.slug}`}
                        className={`block py-1.5 px-2.5 text-sm font-medium rounded-lg transition-colors ${
                          isMainActive && cat.slug === slug
                            ? "bg-rose-petal/10 text-rose-petal font-semibold"
                            : "text-charcoal hover:bg-blush/40 hover:text-rose-petal"
                        }`}
                      >
                        {cat.name}
                      </Link>

                      {subs.length > 0 && (
                        <div className="pl-3 border-l border-border/50 ml-3 space-y-0.5 my-1">
                          {subs.map((sub) => {
                            const isSubActive = sub.slug === slug;
                            return (
                              <Link
                                key={sub.id}
                                href={`/category/${sub.slug}`}
                                className={`block py-1 px-2 text-xs rounded-md transition-colors ${
                                  isSubActive
                                    ? "bg-rose-petal/10 text-rose-petal font-semibold"
                                    : "text-muted-foreground hover:text-charcoal hover:bg-blush/30"
                                }`}
                              >
                                {sub.name}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Products Grid */}
          <div className="flex-1 min-w-0">
            {/* Custom Order Banner for Handmade Category */}
            {(slug.toLowerCase().includes("handmade") ||
              category.name.toLowerCase().includes("handmade") ||
              category.name.toLowerCase().includes("bracelet") ||
              slug.toLowerCase().includes("custom")) && <CustomOrderBanner />}

            {/* Controls toolbar */}
            <div className="sticky top-0 lg:top-0 z-30 bg-ivory py-3 -mt-3">
              <div className="flex items-center h-10 rounded-lg border border-border/60 bg-white shadow-none overflow-hidden divide-x divide-border/60">
                {/* Product count */}
                <span className="shrink-0 px-3 text-xs text-muted-foreground whitespace-nowrap hidden sm:block">
                  {sortedProducts.length} {sortedProducts.length === 1 ? "product" : "products"}
                  {query && ` · "${query}"`}
                </span>
                {/* Search fills remaining space */}
                <CategorySearchBar categoryName={category.name} initialQuery={query ?? ""} />
                {/* Sort */}
                <div className="shrink-0 px-3">
                  <CategorySortDropdown />
                </div>
              </div>
            </div>

            {sortedProducts.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center">
                <SearchX className="w-12 h-12 text-muted-foreground/40 mb-4" />
                <p className="text-charcoal font-medium text-lg">
                  {query ? `No results for "${query}"` : "No products found"}
                </p>
                <p className="text-muted-foreground text-sm mt-1 mb-6">
                  {query
                    ? "Try a different search term or browse the full category."
                    : "No products found in this category yet."}
                </p>
                <div className="flex gap-3">
                  {query && (
                    <Link
                      href={`/category/${slug}`}
                      className="inline-block text-sm font-medium text-rose-petal hover:text-velvet transition-colors border border-rose-petal/30 px-4 py-2 rounded-full"
                    >
                      Clear Search
                    </Link>
                  )}
                  <Link
                    href="/"
                    className="inline-block text-sm font-medium text-charcoal hover:text-rose-petal transition-colors px-4 py-2 rounded-full border border-border"
                  >
                    ← Back to Home
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
                {sortedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
