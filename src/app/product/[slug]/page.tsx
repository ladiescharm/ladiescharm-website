import { notFound } from "next/navigation";
import { getProductBySlug, getRelatedProducts } from "@/lib/data/products";
import { getTopCategories, getSubcategories } from "@/lib/data/categories";
import { getApprovedReviews, getMyReviewForProduct, summarizeReviews, hasDeliveredOrderForProduct, getReviewSummaries } from "@/lib/data/reviews";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { ProductClient } from "./ProductClient";
import { ProductJsonLd } from "@/components/seo/ProductJsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { getLiveStoreSale } from "@/app/actions/coupons";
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

  const description =
    product.product_description || `Shop ${product.name} at Ladies Charm.`;

  // Prefer a base product image; fall back to the first variant image if
  // the product only has variant-level photos. Both are full Supabase
  // storage URLs already, so no metadataBase resolution is needed — this is
  // what WhatsApp/iMessage/Facebook etc. fetch to render the link thumbnail.
  const ogImage =
    product.images[0] ?? product.variants.find((v) => v.images.length > 0)?.images[0];

  return {
    title: product.name,
    description,
    alternates: {
      canonical: `/product/${slug}`,
    },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      siteName: "Ladies Charm",
      images: ogImage ? [{ url: ogImage, alt: product.name }] : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: product.name,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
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

  const [reviews, myReview, hasPurchased, { data: { user } }, relatedReviewSummaries] = await Promise.all([
    getApprovedReviews(product.id),
    getMyReviewForProduct(product.id),
    hasDeliveredOrderForProduct(product.id),
    createClient(await cookies()).auth.getUser(),
    getReviewSummaries(relatedProducts.map((p) => p.id)),
  ]);
  const reviewSummary = summarizeReviews(reviews);
  const storeSale = await getLiveStoreSale();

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

  const breadcrumbItems = [
    { name: "Home", href: "/" },
    ...(product.categorySlug
      ? [{ name: product.categoryName ?? "Category", href: `/category/${product.categorySlug}` }]
      : []),
    { name: product.name, href: `/product/${product.slug}` },
  ];

  return (
    <>
      <ProductJsonLd product={product} reviewSummary={reviewSummary} />
      <BreadcrumbJsonLd items={breadcrumbItems} />
      <ProductClient
        product={product}
        relatedProducts={relatedProducts}
        relatedReviewSummaries={relatedReviewSummaries}
        categories={allCategories}
        reviews={reviews}
        reviewSummary={reviewSummary}
        isLoggedIn={!!user}
        myReview={myReview}
        hasPurchased={hasPurchased}
        salePercent={storeSale?.discountPercent}
      />
    </>
  );
}
