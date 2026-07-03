import { notFound } from "next/navigation";
import { getProductBySlug, getRelatedProducts } from "@/lib/data/products";
import { getTopCategories, getSubcategories } from "@/lib/data/categories";
import { ProductClient } from "./ProductClient";
import type { Metadata } from "next";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  
  if (!product) return { title: "Product Not Found" };
  
  return {
    title: product.name,
    description: product.product_description || product.main_description || "",
  };
}

export default async function ProductPage({
  params,
}: ProductPageProps) {
  const { slug } = await params;
  
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const relatedProducts = await getRelatedProducts(product, 4);
  
  // We need categories to resolve breadcrumbs. Let's fetch top categories and their subs just in case.
  const topCategories = await getTopCategories();
  const allCategories = [...topCategories];
  
  // Fetch subcategories for top categories in parallel to have a flat list for finding parent categories
  await Promise.all(
    topCategories.map(async (tc) => {
      const subs = await getSubcategories(tc.id);
      allCategories.push(...subs);
    })
  );

  return (
    <ProductClient 
       product={product} 
       relatedProducts={relatedProducts} 
       categories={allCategories} 
    />
  );
}
