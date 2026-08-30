import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ui/ProductCard";
import {
  getCategoryBySlug,
  getSubcategories,
  getTopCategories,
  getCategoryTree,
} from "@/lib/data/categories";
import { getProductsByCategory, getAllProducts, getSalesCounts } from "@/lib/data/products";
import { getReviewSummaries } from "@/lib/data/reviews";
import { CategorySortDropdown } from "@/components/category/CategorySortDropdown";
import { CategorySearchBar } from "@/components/category/CategorySearchBar";
import { CategoryPagination } from "@/components/category/CategoryPagination";
import { CategorySidebar } from "@/components/category/CategorySidebar";
import { CustomOrderBanner } from "@/components/custom-order/CustomOrderBanner";
import type { Metadata } from "next";
import type { Product, Category } from "@/lib/types";
import { ChevronRight, SearchX, Grid, Filter } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import MiniSearch from "minisearch";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    q?: string;
    sort?: string;
    page?: string;
    minPrice?: string;
    maxPrice?: string;
    stock?: string;
  }>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;

  if (slug === "all") {
    return {
      title: "Unveil the Collection",
      description: "From first sparkle to forever favorite.",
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

type SortKey = "relevance" | "price_asc" | "price_desc" | "rating_desc" | "reviews_desc" | "popularity_desc" | "stock_desc";

function sortProducts(
  products: Product[],
  sort: SortKey,
  summaries: Map<number, { average: number; count: number }>,
  salesCounts: Map<number, number>,
): Product[] {
  const clone = [...products];
  switch (sort) {
    case "price_asc":
      return clone.sort((a, b) => a.price - b.price);
    case "price_desc":
      return clone.sort((a, b) => b.price - a.price);
    case "rating_desc":
      return clone.sort((a, b) => (summaries.get(b.id)?.average ?? 0) - (summaries.get(a.id)?.average ?? 0));
    case "reviews_desc":
      return clone.sort((a, b) => (summaries.get(b.id)?.count ?? 0) - (summaries.get(a.id)?.count ?? 0));
    case "popularity_desc":
      return clone.sort((a, b) => (salesCounts.get(b.id) ?? 0) - (salesCounts.get(a.id) ?? 0));
    case "stock_desc":
      return clone.sort((a, b) => b.stockQuantity - a.stockQuantity);
    default:
      return clone;
  }
}

const ITEMS_PER_PAGE = 50;

// Fisher–Yates shuffle — "random items" tier of the curated /shop listing.
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// /shop ("all" slug) default order: featured first, then new arrivals
// (minus any that already appeared as featured), then everything else in
// random order. Each product appears exactly once.
function curatedOrder(products: Product[]): Product[] {
  const featured = products.filter(p => p.is_featured);
  const used = new Set(featured.map(p => p.id));
  const newcomer = products.filter(p => p.is_new && !used.has(p.id));
  newcomer.forEach(p => used.add(p.id));
  const rest = shuffle(products.filter(p => !used.has(p.id)));
  return [...featured, ...newcomer, ...rest];
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const {
    q: query,
    sort,
    page: rawPage,
    minPrice,
    maxPrice,
    stock,
  } = await searchParams;
  const isAllProducts = slug === "all";

  // "all" is a virtual category served at /shop, so links pointing back at
  // this listing (pagination, clear search) use the canonical path.
  const listingPath = isAllProducts ? "/shop" : `/category/${slug}`;

  // 1. Handle "all" slug virtually or fetch specific category
  let category = isAllProducts
    ? { id: -1, name: "Unveil the Collection", description: "From first sparkle to forever favorite.", parent_id: null, slug: "all" }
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

  // Deduplicate products
  products = Array.from(new Map(products.map((p) => [p.id, p])).values());

  // Unfiltered product count for this category (drives whether the price
  // filter is shown — independent of any active stock/price/search filters).
  const categoryProductCount = products.length;

  // Calculate price bounds for category before price filtering
  const allCategoryPrices = products.map((p) => p.price);
  const minCategoryPrice =
    allCategoryPrices.length > 0 ? Math.floor(Math.min(...allCategoryPrices)) : 0;
  const maxCategoryPrice =
    allCategoryPrices.length > 0 ? Math.ceil(Math.max(...allCategoryPrices)) : 0;

  // Apply Stock status filter ('in_stock' default, 'out_of_stock', or 'all')
  const currentStock = stock ?? "in_stock";
  if (currentStock === "in_stock") {
    products = products.filter((p) => p.inStock);
  } else if (currentStock === "out_of_stock") {
    products = products.filter((p) => !p.inStock);
  }

  // Apply Price Range filter
  const parsedMinPrice = minPrice ? parseFloat(minPrice) : undefined;
  const parsedMaxPrice = maxPrice ? parseFloat(maxPrice) : undefined;

  if (parsedMinPrice !== undefined && !isNaN(parsedMinPrice)) {
    products = products.filter((p) => p.price >= parsedMinPrice);
  }
  if (parsedMaxPrice !== undefined && !isNaN(parsedMaxPrice)) {
    products = products.filter((p) => p.price <= parsedMaxPrice);
  }

  // /shop ("all" slug) default order: featured first, then new arrivals,
  // then everything else in random order. An explicit sort later overrides
  // this; search keeps the relative order of the matched set.
  if (isAllProducts) {
    products = curatedOrder(products);
  }

  // 3. Apply search (MiniSearch)
  const filteredProducts = query ? searchProducts(products, query) : products;

  // Fetch review summaries + sales counts for sorting
  const allIds = filteredProducts.map((p) => p.id);
  const [reviewSummaries, salesCounts] = await Promise.all([
    getReviewSummaries(allIds),
    getSalesCounts(allIds),
  ]);

  // 4. Apply sort
  const sortedProducts = sortProducts(filteredProducts, (sort as SortKey) ?? "relevance", reviewSummaries, salesCounts);

  // 5. Apply pagination (50 items per page)
  const totalProducts = sortedProducts.length;
  const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(
    Math.max(1, parseInt(rawPage ?? "1", 10) || 1),
    totalPages
  );
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedProducts = sortedProducts.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  // 5. Handle Sidebar and Breadcrumbs navigation data
  const isTopLevel = category.parent_id === null;

  let parentCategory = null;
  if (!isAllProducts && category.parent_id) {
    const topCats = await getTopCategories();
    parentCategory = topCats.find((c) => c.id === category.parent_id) || null;
  }

  const subcategories = !isAllProducts ? await getSubcategories(category.id) : [];
  const siblingCategories =
    !isTopLevel && category.parent_id ? await getSubcategories(category.parent_id) : [];

  const categoriesWithSubs = await getCategoryTree();

  // Handmade/custom categories float their mobile filter above the search
  // bar (inside the sticky toolbar) instead of scrolling away above it.
  const isHandmade =
    slug.toLowerCase().includes("handmade") ||
    category.name.toLowerCase().includes("handmade") ||
    category.name.toLowerCase().includes("bracelet") ||
    slug.toLowerCase().includes("custom");

  const mobileFilterSheet = (
    <Sheet>
      <SheetTrigger asChild>
        <button className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-white border border-border/60 rounded-xl shadow-2xs text-xs font-semibold text-charcoal hover:bg-blush/30 transition-colors">
          <Filter className="w-4 h-4 text-rose-petal" />
          Filter Products & Categories
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-75 sm:w-90 overflow-y-auto p-6">
        <SheetHeader className="p-0 pb-4 mb-4 border-b border-border/40">
          <SheetTitle className="text-sm font-semibold uppercase tracking-wider text-charcoal flex items-center gap-2 p-0 m-0">
            <Filter className="w-4 h-4 text-rose-petal" />
            Filters & Categories
          </SheetTitle>
        </SheetHeader>
        <CategorySidebar
          categoriesWithSubs={categoriesWithSubs}
          currentSlug={slug}
          parentCategoryId={category.parent_id}
          minCategoryPrice={minCategoryPrice}
          maxCategoryPrice={maxCategoryPrice}
          productCount={categoryProductCount}
        />
      </SheetContent>
    </Sheet>
  );

  return (
    <div className="min-h-screen bg-ivory">
      {/* Breadcrumb */}
      <div className="bg-champagne/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground overflow-x-auto whitespace-nowrap scrollbar-none">
            <Link href="/" className="hover:text-rose-petal transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3 shrink-0" />
            {parentCategory && (
              <>
                <Link
                  href={`/category/${parentCategory.slug}`}
                  className="hover:text-rose-petal transition-colors"
                >
                  {parentCategory.name}
                </Link>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </>
            )}
            <span className="text-charcoal font-medium">{category.name}</span>
            {query && (
              <>
                <ChevronRight className="w-3 h-3 shrink-0" />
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Desktop Left Sidebar */}
          <div className="hidden lg:block lg:w-64 shrink-0">
            <div className="sticky top-4">
              <CategorySidebar
                categoriesWithSubs={categoriesWithSubs}
                currentSlug={slug}
                parentCategoryId={category.parent_id}
                minCategoryPrice={minCategoryPrice}
                    maxCategoryPrice={maxCategoryPrice}
                    productCount={categoryProductCount}
                  />
            </div>
          </div>

          {/* Main Products Listing */}
          <div className="flex-1 min-w-0">
            {/* Mobile Filter Button Drawer — before the banner for regular
                categories; handmade floats it sticky above the search instead. */}
            {!isHandmade && <div className="lg:hidden mb-4">{mobileFilterSheet}</div>}

            {/* Custom Order Banner for Handmade Category */}
            {isHandmade && <CustomOrderBanner />}

            {/* Controls toolbar */}
            <div className="sticky top-0 lg:top-0 z-30 bg-ivory py-3 -mt-3">
              {/* Handmade keeps the mobile filter sticky above the search bar */}
              {isHandmade && (
                <div className="lg:hidden mb-3">{mobileFilterSheet}</div>
              )}
              <div className="flex items-center h-10 rounded-lg border border-border/60 bg-white shadow-none overflow-hidden divide-x divide-border/60">
                {/* Product count */}
                <span className="shrink-0 px-3 text-xs text-muted-foreground whitespace-nowrap hidden sm:block">
                  {totalProducts === 0
                    ? "0 products"
                    : `Showing ${startIndex + 1}–${Math.min(startIndex + ITEMS_PER_PAGE, totalProducts)} of ${totalProducts} ${totalProducts === 1 ? "product" : "products"}`}
                  {query && ` · "${query}"`}
                </span>
                {/* Search fills remaining space */}
                <CategorySearchBar categoryName={category.name} initialQuery={query ?? ""} />
                {/* Sort */}
                <div className="shrink-0 px-3">
                  <CategorySortDropdown />
                </div>
              </div>

              {/* Sub-category badges directly under the search bar */}
              {subcategories.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {subcategories.map((sub) => (
                    <Link
                      key={sub.id}
                      href={`/category/${sub.slug}`}
                      className="inline-flex items-center rounded-full border border-border/60 bg-white px-3 py-1 text-xs font-medium text-charcoal/70 hover:border-rose-petal/40 hover:text-rose-petal transition-colors"
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              )}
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
                      href={listingPath}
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
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
                  {paginatedProducts.map((product) => (
                    <ProductCard key={product.id} product={product} reviewSummary={reviewSummaries.get(product.id)} />
                  ))}
                </div>
                <CategoryPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  baseUrl={listingPath}
                  searchParams={{ q: query, sort }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
