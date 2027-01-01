import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getLiveStoreSale } from "@/app/actions/coupons";
import type { Product } from "@/lib/types";
import { productCardData } from "@/lib/product-card";
import images from "./storefront-images.json";

// Share only within the current React server render, including the root layout.
export const getRequestUser = cache(async () => {
  const { data: { user } } = await createClient(await cookies()).auth.getUser();
  return user;
});

// Guest cart sessions can own orders but must never unlock account UI.
export async function getStorefrontUser() {
  const user = await getRequestUser();
  return user && !user.is_anonymous ? user : null;
}

export const getStorefrontSale = cache(getLiveStoreSale);

// Match exact original URLs so new uploads work immediately without a rebuild.
// Keep full-resolution originals for galleries, zoom, and admin tools.
const previews: Record<string, string> = {
  ...images,
  "/announcement.png": "/announcement.webp",
};

export function storefrontImage(src: string) {
  return Object.hasOwn(previews, src) ? previews[src] : src;
}

// The cart keeps the original URLs.
export function storefrontCard(product: Product) {
  const card = productCardData(product);
  return {
    ...card,
    image: card.image && storefrontImage(card.image),
    colors: card.colors.map((color) => ({ ...color, image: storefrontImage(color.image) })),
  };
}
