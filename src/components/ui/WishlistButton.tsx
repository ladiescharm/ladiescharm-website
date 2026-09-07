"use client";

import { Heart } from "lucide-react";
import type { Product } from "@/lib/types";
import { useWishlist } from "@/components/wishlist/WishlistProvider";

interface WishlistButtonProps {
  product: Pick<Product, "id" | "name">;
  /** Override the button's own size/shape. Default matches ProductCard's corner badge. */
  className?: string;
  /** Override the heart icon's size. */
  iconClassName?: string;
}

/**
 * Reusable heart toggle backed by the real WishlistProvider (optimistic
 * add/remove + toast). Used on ProductCard and the product detail page.
 * Always stopPropagation/preventDefault — this is frequently nested inside a
 * parent <Link> (the whole card), and must never trigger navigation.
 */
export function WishlistButton({ product, className, iconClassName }: WishlistButtonProps) {
  const { isInWishlist, toggleWishlist } = useWishlist();
  const active = isInWishlist(product.id);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWishlist(product);
      }}
      aria-label={active ? "Remove from wishlist" : "Add to wishlist"}
      aria-pressed={active}
      className={
        className ??
        "w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors shadow-sm"
      }
    >
      <Heart
        className={
          iconClassName ??
          `w-3.5 h-3.5 sm:w-4 sm:h-4 transition-colors ${
            active ? "fill-primary text-primary" : "text-foreground/50"
          }`
        }
      />
    </button>
  );
}
