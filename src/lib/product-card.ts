import { compareColorOptions, isMulticolorHex } from "@/lib/colors";
import type { Product } from "@/lib/types";

// Only four colors can be previewed on a card. Keep the true counts for
// the "+N" and variant labels without sending entire galleries to the browser.
export function productCardData(product: Product) {
  const colorKey = Object.keys(product.variants[0]?.options ?? {}).find(
    (key) => key.toLowerCase() === "color"
  );
  const hexByValue = new Map(
    (product.customizations.find((c) => c.label === colorKey)?.options ?? [])
      .map((option) => [option.value, option.hex])
  );
  const seen = new Set<string>();
  const colors = [];
  if (colorKey) {
    for (const variant of product.variants) {
      const name = variant.options[colorKey];
      const image = variant.images[0];
      const hex = hexByValue.get(name);
      if (!name || !image || !hex || seen.has(name)) continue;
      seen.add(name);
      colors.push({
        id: variant.id, name, image, hex,
        multicolor: isMulticolorHex(hex),
        tag: variant.imageTags?.[image],
      });
    }
    colors.sort((a, b) => compareColorOptions(
      { value: a.name, hex: a.hex }, { value: b.name, hex: b.hex }
    ));
  }

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    categoryName: product.categoryName,
    created_at: product.created_at,
    salesCount: product.salesCount,
    variantCount: product.variants.length,
    image: product.images[0] ?? colors[0]?.image,
    colors: colors.slice(0, 4),
    colorCount: colors.length,
    // Only direct-add cards need product data for the optimistic cart.
    cartProduct: product.variants.length > 1 ? null : {
      ...product,
      cost: null,
      product_description: null,
      highlights: null,
      tags: [],
      images: product.images.slice(0, 1),
      variants: product.variants.map((variant) => ({
        ...variant, cost: null, images: variant.images.slice(0, 1), imageTags: undefined,
      })),
    },
  };
}

export type ProductCardData = ReturnType<typeof productCardData>;
