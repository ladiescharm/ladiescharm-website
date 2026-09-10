import type { Product } from "@/lib/types";
import type { ReviewSummary } from "@/lib/data/reviews";
import { SITE_URL } from "@/lib/utils";

interface ProductJsonLdProps {
  product: Product;
  reviewSummary: ReviewSummary;
}

export function ProductJsonLd({ product, reviewSummary }: ProductJsonLdProps) {
  const effectivePrice = product.special_price ?? product.price;
  const offer: Record<string, unknown> = {
    "@type": "Offer",
    priceCurrency: "PKR",
    price: effectivePrice,
    availability: product.inStock
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock",
    url: `${SITE_URL}/product/${product.slug}`,
    seller: {
      "@type": "Organization",
      name: "Ladies Charm",
    },
  };

  if (product.compareAtPrice && product.compareAtPrice > effectivePrice) {
    offer.priceValidFrom = new Date().toISOString();
  }

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.product_description || undefined,
    image: product.images.length > 0 ? product.images : undefined,
    sku: product.sku || undefined,
    brand: {
      "@type": "Brand",
      name: "Ladies Charm",
    },
    offers: offer,
  };

  if (reviewSummary.count > 0) {
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: reviewSummary.average,
      reviewCount: reviewSummary.count,
    };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
