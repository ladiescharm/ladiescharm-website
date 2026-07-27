"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useTransition,
} from "react";
import type { Product } from "@/lib/types";
import { createClient } from "@/utils/supabase/client";
import {
  getWishlistProductIds,
  addWishlistItem,
  removeWishlistItem,
} from "@/app/actions/wishlist";
import { toast } from "sonner";

interface WishlistContextType {
  productIds: Set<number>;
  isLoading: boolean;
  isInWishlist: (productId: number) => boolean;
  /** Optimistic add/remove — pass the full product so we can toast its name. */
  toggleWishlist: (product: Pick<Product, "id" | "name">) => void;
  totalItems: number;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [productIds, setProductIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [, startTransition] = useTransition();

  // Load saved product ids on mount (runs after CartProvider's anonymous
  // sign-in has had a chance to fire — same auth.uid() backs both), and
  // keep it in sync with auth changes so a logout doesn't leave the
  // previous user's wishlist lingering in memory.
  useEffect(() => {
    let cancelled = false;

    async function loadWishlist() {
      setIsLoading(true);
      try {
        await new Promise((r) => setTimeout(r, 100));
        const ids = await getWishlistProductIds();
        if (!cancelled) setProductIds(new Set(ids));
      } catch (err) {
        console.error("loadWishlist error:", err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadWishlist();

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setProductIds(new Set());
        loadWishlist();
      } else if (event === "SIGNED_IN") {
        loadWishlist();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const isInWishlist = useCallback(
    (productId: number) => productIds.has(productId),
    [productIds]
  );

  const toggleWishlist = useCallback(
    (product: Pick<Product, "id" | "name">) => {
      const wasIn = productIds.has(product.id);

      // Optimistic update
      setProductIds((prev) => {
        const next = new Set(prev);
        if (wasIn) {
          next.delete(product.id);
        } else {
          next.add(product.id);
        }
        return next;
      });

      startTransition(async () => {
        const { error } = wasIn
          ? await removeWishlistItem(product.id)
          : await addWishlistItem(product.id);

        if (error) {
          console.error("toggleWishlist SA failed:", error);
          // Rollback
          setProductIds((prev) => {
            const next = new Set(prev);
            if (wasIn) {
              next.add(product.id);
            } else {
              next.delete(product.id);
            }
            return next;
          });
          toast.error("Couldn't update your wishlist. Please try again.");
          return;
        }

        toast.success(
          wasIn ? `Removed ${product.name} from wishlist` : `Added ${product.name} to wishlist`
        );
      });
    },
    [productIds]
  );

  return (
    <WishlistContext.Provider
      value={{
        productIds,
        isLoading,
        isInWishlist,
        toggleWishlist,
        totalItems: productIds.size,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
