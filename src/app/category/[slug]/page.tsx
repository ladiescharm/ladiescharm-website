import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ui/ProductCard";
import {
  getCategoryBySlug,
  getSubcategories,
  getTopCategories,
} from "@/lib/data/categories";
import { getProductsByCategory, getProductsByCategorySlug } from "@/lib/data/products";
import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category Not Found" };
  return {
    title: category.name,
    description: category.description,
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);

  if (!category) {
    notFound();
  }

  // Get products: for top-level categories, get products from all subcategories too
  const isTopLevel = category.parent_id === null;
  let products;
  if (isTopLevel) {
    const subcats = await getSubcategories(category.id);
    const allCategoryIds = [category.id, ...subcats.map((s) => s.id)];
    const productPromises = allCategoryIds.map((id) => getProductsByCategory(id));
    const productsArrays = await Promise.all(productPromises);
    products = productsArrays.flat();
  } else {
    products = await getProductsByCategory(category.id);
  }

  // For breadcrumb
  let parentCategory = null;
  if (category.parent_id) {
    const topCats = await getTopCategories();
    parentCategory = topCats.find((c) => c.id === category.parent_id) || null;
  }

  // Subcategories for sidebar/filter
  const subcategories = isTopLevel ? await getSubcategories(category.id) : [];
  const siblingCategories = category.parent_id
    ? await getSubcategories(category.parent_id)
    : [];
  
  const allTopCategories = await getTopCategories();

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
          </nav>
        </div>
      </div>

      {/* Category Header */}
      <div className="bg-linear-to-r from-blush via-champagne to-blush">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 text-center">
          <h1 className="font-heading text-3xl lg:text-4xl font-bold text-charcoal">
            {category.name}
          </h1>
          <p className="mt-3 text-charcoal/70 max-w-lg mx-auto">
            {category.description}
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar */}
          <aside className="lg:w-56 shrink-0">
            <div className="sticky top-24 space-y-6">
              {/* Subcategories */}
              {(subcategories.length > 0 || siblingCategories.length > 0) && (
                <div>
                  <h3 className="text-sm font-semibold text-charcoal mb-3 uppercase tracking-wider">
                    {isTopLevel ? "Subcategories" : "Categories"}
                  </h3>
                  <div className="space-y-1">
                    {isTopLevel && (
                      <Link
                        href={`/category/${category.slug}`}
                        className="block py-2 px-3 text-sm rounded-lg bg-rose-petal/10 text-rose-petal font-medium"
                      >
                        All {category.name}
                      </Link>
                    )}
                    {(isTopLevel ? subcategories : siblingCategories).map(
                      (sub) => (
                        <Link
                          key={sub.id}
                          href={`/category/${sub.slug}`}
                          className={`block py-2 px-3 text-sm rounded-lg transition-colors ${
                            sub.slug === slug
                              ? "bg-rose-petal/10 text-rose-petal font-medium"
                              : "text-charcoal/70 hover:bg-blush/50 hover:text-charcoal"
                          }`}
                        >
                          {sub.name}
                        </Link>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* All top categories */}
              <div>
                <h3 className="text-sm font-semibold text-charcoal mb-3 uppercase tracking-wider">
                  All Categories
                </h3>
                <div className="space-y-1">
                  {allTopCategories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/category/${cat.slug}`}
                      className={`block py-2 px-3 text-sm rounded-lg transition-colors ${
                        cat.slug === slug ||
                        cat.id === category.parent_id
                          ? "bg-rose-petal/10 text-rose-petal font-medium"
                          : "text-charcoal/70 hover:bg-blush/50 hover:text-charcoal"
                      }`}
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Products Grid */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-6">
              <p className="text-sm text-muted-foreground">
                {products.length} product{products.length !== 1 ? "s" : ""}
              </p>
            </div>

            {products.length === 0 ? (
              <div className="text-center py-20">
                <p className="text-muted-foreground">
                  No products found in this category yet.
                </p>
                <Link
                  href="/"
                  className="inline-block mt-4 text-sm font-medium text-rose-petal hover:text-velvet transition-colors"
                >
                  ← Back to Home
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 lg:gap-6">
                {products.map((product) => (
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
