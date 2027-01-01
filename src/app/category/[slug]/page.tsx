import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ui/ProductCard";
import {
  getCategoryBySlug,
  getSubcategories,
  getCategoryTree,
} from "@/lib/data/categories";
import type { ListingItem } from "@/lib/listing";
import { getListingProducts, getShopIndex } from "@/lib/data/products";
import { getReviewSummaries } from "@/lib/data/reviews";
import { getStorefrontSale, storefrontCard } from "@/lib/data/storefront";
import { getSaleUnitPrice } from "@/lib/item-pricing";
import { filterNewArrivalsWithFallback, isNewArrival } from "@/lib/utils";
import { CategorySortDropdown } from "@/components/category/CategorySortDropdown";
import { CategorySearchBar } from "@/components/category/CategorySearchBar";
import { PaginationNav } from "@/components/ui/PaginationNav";
import {
  Empty,
  EmptyMedia,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
import { CategorySidebar } from "@/components/category/CategorySidebar";
import { CustomOrderBanner } from "@/components/custom-order/CustomOrderBanner";
import type { Metadata } from "next";
import type { Product, Category, CategoryWithSubs } from "@/lib/types";
import { ChevronRight, SearchX, Filter, ArrowLeft } from "lucide-react";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { searchProducts } from "@/lib/search";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    q?: string;
    sort?: string;
    page?: string;
    minPrice?: string;
    maxPrice?: string;
    stock?: string;
    new?: string;
  }>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;

  const canonicalPath = slug === "all" ? "/shop" : `/category/${slug}`;

  if (slug === "all") {
    const title = "Unveil the Collection";
    const description = "From first sparkle to forever favorite. Shop the full Ladies Charm collection of beads, jewelry, and craft findings.";
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      keywords: ["jewelry", "beads", "accessories", "jewelry making", "Pakistan", "online store", "Ladies Charm"],
      openGraph: {
        title,
        description,
        type: "website",
        siteName: "Ladies Charm",
      },
    };
  }

  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category Not Found" };

  const description =
    category.description || `Shop ${category.name} at Ladies Charm — nationwide delivery across Pakistan.`;

  return {
    title: category.name,
    description,
    alternates: { canonical: canonicalPath },
    keywords: [category.name, "jewelry", "beads", "Pakistan", "online store", "Ladies Charm"],
    openGraph: {
      title: category.name,
      description,
      type: "website",
      siteName: "Ladies Charm",
      images: category.image_url ? [{ url: category.image_url, alt: category.name }] : undefined,
    },
    twitter: {
      card: category.image_url ? "summary_large_image" : "summary",
      title: category.name,
      description,
      images: category.image_url ? [category.image_url] : undefined,
    },
  };
}

type SortKey = "relevance" | "price_asc" | "price_desc" | "rating_desc" | "reviews_desc" | "popularity_desc" | "stock_desc";

function sortProducts(
  products: ListingItem[],
  sort: SortKey,
  summaries: Map<number, { average: number; count: number }>,
  priceOf: (p: ListingItem) => number,
): ListingItem[] {
  const clone = [...products];
  switch (sort) {
    case "price_asc":
      return clone.sort((a, b) => priceOf(a) - priceOf(b));
    case "price_desc":
      return clone.sort((a, b) => priceOf(b) - priceOf(a));
    case "rating_desc":
      return clone.sort((a, b) => (summaries.get(b.id)?.average ?? 0) - (summaries.get(a.id)?.average ?? 0));
    case "reviews_desc":
      return clone.sort((a, b) => (summaries.get(b.id)?.count ?? 0) - (summaries.get(a.id)?.count ?? 0));
    case "popularity_desc":
      return clone.sort((a, b) => b.salesCount - a.salesCount);
    case "stock_desc":
      return clone.sort((a, b) => b.stockQuantity - a.stockQuantity);
    default:
      return clone;
  }
}

const ITEMS_PER_PAGE = 50;

// Fisher–Yates shuffle — "random items" tier of the curated /shop listing.
// Root-first chain of ancestors for the current category, derived from the
// full category tree (e.g. [top, middle, child]).
function findAncestorChain(
  nodes: CategoryWithSubs[],
  targetId: number
): CategoryWithSubs[] | null {
  for (const node of nodes) {
    if (node.id === targetId) return [node];
    const found = findAncestorChain(node.subs, targetId);
    if (found) return [node, ...found];
  }
  return null;
}

function buildParentCategoryNameMap(nodes: CategoryWithSubs[]): Map<number, string> {
  const map = new Map<number, string>();
  const walk = (node: CategoryWithSubs, parentName?: string) => {
    if (parentName) {
      map.set(node.id, parentName);
    }
    for (const sub of node.subs) {
      walk(sub, node.name);
    }
  };
  for (const root of nodes) {
    walk(root);
  }
  return map;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// /shop ("all" slug) relevance order — a continuous rail with no headings:
// 8 best sellers → 20 newest → 6 new arrivals → everything else shuffled.
// Each product appears exactly once.
function curatedOrder(products: ListingItem[]): ListingItem[] {
  const used = new Set<number>();

  const bestSellers = [...products]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 8);
  bestSellers.forEach((p) => used.add(p.id));

  const newest = products
    .filter((p) => !used.has(p.id))
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .slice(0, 20);
  newest.forEach((p) => used.add(p.id));

  const newArrivals = products
    .filter((p) => !used.has(p.id) && isNewArrival(p.created_at))
    .slice(0, 6);
  newArrivals.forEach((p) => used.add(p.id));

  const rest = shuffle(products.filter((p) => !used.has(p.id)));

  return [...bestSellers, ...newest, ...newArrivals, ...rest];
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
    new: showNewOnly,
  } = await searchParams;
  const isAllProducts = slug === "all";

  // "all" is a virtual category served at /shop, so links pointing back at
  // this listing (pagination, clear search) use the canonical path.
  const listingPath = isAllProducts ? "/shop" : `/category/${slug}`;

  // 1. Handle "all" slug virtually or fetch specific category
  const category = isAllProducts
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

  const subcategories = isAllProducts ? [] : await getSubcategories(category.id);
  const categoryIds = isAllProducts
    ? null
    : category.parent_id === null
      ? [category.id, ...subcategories.map((sub) => sub.id)]
      : [category.id];
  // Search needs descriptions and variant options, and individual categories
  // are small. Only the full shop benefits from paging before fetching details.
  const pageBeforeDetails = isAllProducts && !query;
  const [listing, storeSale, categoriesWithSubs] = await Promise.all([
    pageBeforeDetails ? getShopIndex() : getListingProducts({ categoryIds, searching: Boolean(query) }),
    getStorefrontSale(),
    getCategoryTree(),
  ]);
  let products: ListingItem[] = listing;

  // New Arrivals filter (?new=1) — restricts to recent arrivals, falling back
  // to the latest 8 products when none fall within the 14-day window.
  const newArrivalsOnly = showNewOnly === "1";
  if (newArrivalsOnly) {
    products = filterNewArrivalsWithFallback(products, 8);
  }

  // Price filter, price bounds and price sort all work on the price the
  // shopper actually sees — the sale price while a store-wide sale is live.
  const shelfPrice = (p: ListingItem) => getSaleUnitPrice(p.price, storeSale?.discountPercent ?? 0);

  // Unfiltered product count for this category (drives whether the price
  // filter is shown — independent of any active stock/price/search filters).
  const categoryProductCount = products.length;

  // Calculate price bounds for category before price filtering
  const allCategoryPrices = products.map(shelfPrice);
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
    products = products.filter((p) => shelfPrice(p) >= parsedMinPrice);
  }
  if (parsedMaxPrice !== undefined && !isNaN(parsedMaxPrice)) {
    products = products.filter((p) => shelfPrice(p) <= parsedMaxPrice);
  }

  // /shop ("all" slug) default order: best sellers first, then everything
  // else in random order. Skip shuffling when searching so MiniSearch
  // relevance order stays intact.
  if (pageBeforeDetails) {
    products = curatedOrder(products);
  }

  // 3. Apply search (MiniSearch)
  const hasDetails = (item: ListingItem): item is Product => "variants" in item;
  const filteredProducts = query
    ? searchProducts(products.filter(hasDetails), query, buildParentCategoryNameMap(categoriesWithSubs))
    : products;

  // Sales are already included in the listing. Only review-based sorting
  // needs ratings for products outside the current page.
  const sortByReviews = sort === "rating_desc" || sort === "reviews_desc";
  const sortSummaries = sortByReviews
    ? await getReviewSummaries(filteredProducts.map((p) => p.id))
    : undefined;
  const sortedProducts = sortProducts(
    filteredProducts, (sort as SortKey) ?? "relevance", sortSummaries ?? new Map(), shelfPrice
  );

  // 5. Apply pagination (50 items per page)
  const totalProducts = sortedProducts.length;
  const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(
    Math.max(1, parseInt(rawPage ?? "1", 10) || 1),
    totalPages
  );
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const pageItems = sortedProducts.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  const productIds = pageItems.map((p) => p.id);
  const [paginatedProducts, reviewSummaries] = await Promise.all([
    pageBeforeDetails ? getListingProducts({ productIds }) : pageItems.filter(hasDetails),
    sortSummaries ?? getReviewSummaries(productIds),
  ]);
  const parentCategory = categoriesWithSubs.find((cat) => cat.id === category.parent_id);
  const badgeCategories = isAllProducts ? categoriesWithSubs : subcategories;

  // Ancestors of the current category (root first, excluding itself) for the
  // chip row, so nested categories render as: parent > grandchild > active…
  const ancestorChips = isAllProducts
    ? []
    : (findAncestorChain(categoriesWithSubs, category.id) ?? []).slice(0, -1);

  // Handmade/custom categories float their own banner; the mobile filter is
  // now a compact icon inside the search toolbar (see toolbar render below).
  const isHandmade =
    slug.toLowerCase().includes("handmade") ||
    category.name.toLowerCase().includes("handmade") ||
    category.name.toLowerCase().includes("bracelet") ||
    slug.toLowerCase().includes("custom");

  const mobileFilterSheet = (
    <Sheet>
      <SheetTrigger asChild>
        <button className="flex items-center justify-center w-9 h-9 rounded-l-lg text-foreground hover:bg-muted/30 transition-colors" aria-label="Filter products and categories">
          <Filter className="w-4 h-4 text-primary" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-6">
        <SheetHeader className="p-0 pb-4 mb-4 border-b border-border/40">
          <SheetTitle className="text-sm font-semibold uppercase tracking-wider text-foreground flex items-center gap-2 p-0 m-0">
            <Filter className="w-4 h-4 text-primary" />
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

  const breadcrumbItems = [
    { name: "Home", href: "/" },
    ...(parentCategory
      ? [{ name: parentCategory.name, href: `/category/${parentCategory.slug}` }]
      : []),
    { name: category.name, href: listingPath },
  ];

  // Filter chips shown under the search bar.
  const chipLinks = [
    { href: "/shop", label: "All Products", active: isAllProducts && !newArrivalsOnly },
    { href: `${listingPath}?new=1`, label: "New Arrivals", active: newArrivalsOnly },
    ...ancestorChips.map((anc) => ({ href: `/category/${anc.slug}`, label: anc.name, active: false })),
    ...(!isAllProducts ? [{ href: `/category/${slug}`, label: category.name, active: true }] : []),
    ...badgeCategories.map((sub) => ({ href: `/category/${sub.slug}`, label: sub.name, active: false })),
  ];

  return (
    <div className="min-h-screen bg-background">
      <BreadcrumbJsonLd items={breadcrumbItems} />
      {/* Breadcrumb */}
      <div className="bg-secondary/50 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground overflow-x-auto whitespace-nowrap scrollbar-none">
            <Link href="/" className="hover:text-primary transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3 shrink-0" />
            {parentCategory && (
              <>
                <Link
                  href={`/category/${parentCategory.slug}`}
                  className="hover:text-primary transition-colors"
                >
                  {parentCategory.name}
                </Link>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </>
            )}
            <span className="text-foreground font-medium">{category.name}</span>
            {query && (
              <>
                <ChevronRight className="w-3 h-3 shrink-0" />
                <span className="text-foreground/60 italic">&ldquo;{query}&rdquo;</span>
              </>
            )}
          </nav>
        </div>
      </div>

      {/* Category Header */}
      <div className="bg-linear-to-r from-muted via-secondary to-muted">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 text-center">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
            {query
              ? isAllProducts
                ? "Search results"
                : `Search results in ${category.name}`
              : category.name}
          </h1>
          {query ? (
            <p className="mt-3 text-foreground/70 max-w-lg mx-auto">
              Showing results for <span className="font-medium text-foreground">&ldquo;{query}&rdquo;</span>
            </p>
          ) : (
            <p className="mt-3 text-foreground/70 max-w-lg mx-auto">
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
{/* Custom Order Banner for Handmade Category */}
            {isHandmade && <CustomOrderBanner />}

            {/* Controls toolbar */}
            <div className="sticky top-0 lg:top-0 z-30 bg-background py-3 -mt-3">
              <div className="relative flex items-center h-10 rounded-lg border border-border/60 bg-card shadow-none divide-x divide-border/60">
                {/* Mobile filter icon + sort stay together in the toolbar row */}
                <div className="lg:hidden shrink-0">{mobileFilterSheet}</div>
                {/* Product count */}
                <span className="shrink-0 px-3 text-xs text-muted-foreground whitespace-nowrap hidden sm:block">
                  {totalProducts === 0
                    ? "0 products"
                    : `Showing ${startIndex + 1}–${Math.min(startIndex + ITEMS_PER_PAGE, totalProducts)} of ${totalProducts} ${totalProducts === 1 ? "product" : "products"}`}
                  {query && ` · "${query}"`}
                </span>
                {/* Search fills remaining space */}
                <CategorySearchBar
                  categoryName={category.name}
                  categorySlug={isAllProducts ? undefined : slug}
                  initialQuery={query ?? ""}
                  placeholder={isAllProducts ? "Search products…" : `Search in ${category.name}…`}
                />
                {/* Sort */}
                <div className="shrink-0 px-3">
                  <CategorySortDropdown />
                </div>
              </div>

              {/* Filter chips — one row: scrolls sideways with an edge fade below lg, wraps on lg+ */}
              <div className="mt-3 flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4 sm:-mx-6 sm:px-6 mask-[linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)] lg:mx-0 lg:px-0 lg:flex-wrap lg:overflow-visible lg:mask-none">
                {chipLinks.map((chip) => (
                  <Link
                    key={`${chip.href}-${chip.label}`}
                    href={chip.href}
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      chip.active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border/60 bg-card text-foreground/70 hover:border-primary/40 hover:text-primary"
                    }`}
                    aria-current={chip.active ? "page" : undefined}
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>
            </div>

            {sortedProducts.length === 0 ? (
              <Empty>
                <EmptyMedia variant="icon">
                  <SearchX className="size-4" />
                </EmptyMedia>
                <EmptyHeader>
                  <EmptyTitle>
                    {query ? `No results for "${query}"` : "No products found"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {query
                      ? "Try a different search term or browse the full category."
                      : "No products found in this category yet."}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  {query && (
                    <Link
                      href={listingPath}
                      className="inline-block text-sm font-medium text-primary hover:text-accent-foreground transition-colors border border-primary/30 px-4 py-2 rounded-full"
                    >
                      Clear Search
                    </Link>
                  )}
                  {query && !isAllProducts && (
                    <Link
                      href={`/shop?q=${encodeURIComponent(query)}`}
                      className="inline-block text-sm font-medium text-primary hover:text-accent-foreground transition-colors border border-primary/30 px-4 py-2 rounded-full"
                    >
                      Search all products
                    </Link>
                  )}
                  <Link
                    href="/"
                    className="inline-block text-sm font-medium text-foreground hover:text-primary transition-colors px-4 py-2 rounded-full border border-border"
                  >
                    <ArrowLeft className="w-4 h-4 inline-block align-text-bottom mr-1" /> Back to Home
                  </Link>
                </EmptyContent>
              </Empty>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
                  {paginatedProducts.map((product, index) => (
                    <div key={product.id} style={{ contentVisibility: "auto", containIntrinsicSize: "0 420px" }}>
                      <ProductCard product={storefrontCard(product)} eager={index < 2} salePercent={storeSale?.discountPercent} reviewSummary={reviewSummaries.get(product.id)} />
                    </div>
                  ))}
                </div>
                <PaginationNav
                  currentPage={currentPage}
                  totalPages={totalPages}
                  hrefFor={(page) => {
                    const params = new URLSearchParams();
                    if (query) params.set("q", query);
                    if (sort) params.set("sort", sort);
                    if (minPrice) params.set("minPrice", minPrice);
                    if (maxPrice) params.set("maxPrice", maxPrice);
                    if (stock) params.set("stock", stock);
                    if (showNewOnly) params.set("new", showNewOnly);
                    if (page > 1) params.set("page", String(page));
                    const qs = params.toString();
                    return qs ? `${listingPath}?${qs}` : listingPath;
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
