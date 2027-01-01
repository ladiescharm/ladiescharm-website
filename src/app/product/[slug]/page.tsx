import { notFound } from "next/navigation";
import { getProductBySlug, getRelatedProducts } from "@/lib/data/products";
import { getAllCategories } from "@/lib/data/categories";
import { getApprovedReviews, getMyReviewForProduct, summarizeReviews, hasDeliveredOrderForProduct, getReviewSummaries } from "@/lib/data/reviews";
import { ProductClient } from "./ProductClient";
import { ProductJsonLd } from "@/components/seo/ProductJsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { getStorefrontSale, getStorefrontUser, storefrontCard, storefrontImage } from "@/lib/data/storefront";
import type { Metadata } from "next";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ color?: string }>;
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
  searchParams,
}: ProductPageProps) {
  const [{ slug }, { color }] = await Promise.all([params, searchParams]);

  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const related = getRelatedProducts(product, 4);

  const [
    reviews,
    myReview,
    hasPurchased,
    user,
    relatedProducts,
    relatedReviewSummaries,
    storeSale,
    allCategories,
  ] = await Promise.all([
    getApprovedReviews(product.id),
    getMyReviewForProduct(product.id),
    hasDeliveredOrderForProduct(product.id),
    getStorefrontUser(),
    related,
    related.then((items) => getReviewSummaries(items.map((p) => p.id))),
    getStorefrontSale(),
    getAllCategories(),
  ]);
  const reviewSummary = summarizeReviews(reviews);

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
        coverPreview={product.images[0] ? storefrontImage(product.images[0]) : undefined}
        relatedProducts={relatedProducts.map(storefrontCard)}
        relatedReviewSummaries={relatedReviewSummaries}
        categories={allCategories}
        reviews={reviews}
        reviewSummary={reviewSummary}
        isLoggedIn={Boolean(user)}
        myReview={myReview}
        hasPurchased={hasPurchased}
        salePercent={storeSale?.discountPercent}
        initialColor={color}
      />
    </>
  );
}
