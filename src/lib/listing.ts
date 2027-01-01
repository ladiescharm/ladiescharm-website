import type { Product } from "@/lib/types";

export type ListingItem = Pick<Product,
  "id" | "created_at" | "price" | "stockQuantity" | "inStock" | "salesCount"
>;

interface PriceAndStock {
  price: number | null;
  stock: number | null;
}

// Full products and the lightweight shop query must agree on the price and
// availability shown to customers, including unpriced and variantless items.
export function listingItem(row: PriceAndStock & {
  id: number;
  created_at: string;
  sales_count: number | null;
  daraz_sales_count: number | null;
  physical_sales_count: number | null;
  product_variants: PriceAndStock[];
}): ListingItem {
  let price = Infinity;
  let stockQuantity = 0;
  let inStock = false;
  const options = row.product_variants.length ? row.product_variants : [row];
  for (const option of options) {
    if (option.price != null && option.price > 0) price = Math.min(price, option.price);
    stockQuantity += option.stock ?? 0;
    if ((option.stock ?? 0) > 0) inStock = true;
  }
  return {
    id: row.id,
    created_at: row.created_at,
    price: price === Infinity ? 0 : price,
    stockQuantity,
    inStock,
    salesCount: (row.sales_count ?? 0) + (row.daraz_sales_count ?? 0) + (row.physical_sales_count ?? 0),
  };
}
