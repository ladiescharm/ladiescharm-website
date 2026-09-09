"use client";

import * as React from "react";
import type { Product, Category } from "@/lib/types";
import { ProductClient } from "@/app/product/[slug]/ProductClient";
import { DarazDraftActions, type Message } from "./DarazDraftActions";

/** Client wrapper: holds the live draft product so AI chat turns can re-render the preview. */
export function DarazPreview({
  product: initialProduct,
  categories,
  darazId,
  initialMessages = [],
}: {
  product: Product;
  categories: Category[];
  darazId: string;
  initialMessages?: Message[];
}) {
  const [product, setProduct] = React.useState<Product>(initialProduct);

  return (
    <div className="bg-card/40 flex flex-col lg:flex-row lg:pr-96">
      <div className="min-w-0 flex-1">
        <ProductClient
          product={product}
          relatedProducts={[]}
          reviews={[]}
          reviewSummary={{ average: 0, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }}
          categories={categories}
          isLoggedIn={false}
          myReview={null}
          hasPurchased={false}
          showReviews={false}
        />
      </div>
      <DarazDraftActions
        darazId={darazId}
        productName={product.name}
        initialMessages={initialMessages}
        onPreviewUpdate={(p) => setProduct(p)}
      />
    </div>
  );
}