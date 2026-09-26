"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useTransition,
} from "react";
import { createClient } from "@/utils/supabase/client";
import type { CartItem, Product, SelectedCustomizations } from "@/lib/types";
import {
  getCartItems,
  addCartItem,
  updateCartItemQuantity,
  removeCartItem,
  removeCartItems,
  clearCartItems,
} from "@/app/actions/cart";
import { getItemPricing } from "@/lib/item-pricing";

interface CartContextType {
  items: CartItem[];
  isOpen: boolean;
  isLoading: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (
    product: Product,
    variantId: number | null,
    quantity: number,
    specialNote: string,
    /** Derived from variant.options — passed for immediate optimistic display */
    customizations: SelectedCustomizations,
    /** `openDrawer: false` for callers that navigate away right after (Buy
     *  Now → checkout), so the drawer never flashes open over the navigation. */
    options?: { openDrawer?: boolean }
  ) => void;
  removeItem: (cartItemId: string) => void;
  /** Removes several items at once and, unlike removeItem, awaits the DB
   * removal instead of firing it in the background — needed by callers
   * (e.g. checkout, placing a partial-cart order) that navigate away right
   * after, since an un-awaited background removal can get cut off mid-flight
   * by that navigation. */
  removeItems: (cartItemIds: string[]) => Promise<void>;
  updateQuantity: (cartItemId: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** Stable deduplication key per product+variant combo. Exported so callers that
 *  navigate straight to checkout (Buy Now) can forward exactly this line id. */
export function makeCartItemId(productId: number, variantId: number | null): string {
  return `${productId}__v${variantId ?? 0}`;
}

function getMaxStock(product: Product, variantId: number | null): number {
  if (variantId !== null) {
    const variant = product.variants.find((v) => v.id === variantId);
    return variant ? variant.stock : 0;
  }
  return product.stockQuantity;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [, startTransition] = useTransition();

  // ── 1&2. Ensure a session exists, load the cart for it, and keep both in
  // sync with auth state changes — most importantly SIGNED_OUT, so a
  // logout doesn't leave the previous user's cart lingering in memory. ────
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    // Returns true if a session already existed. When it didn't, this signs
    // in anonymously, which itself fires a SIGNED_IN event — the listener
    // below reloads the cart for that, so callers only need to load the
    // cart themselves when a session already existed (no event will fire).
    async function ensureSession(): Promise<boolean> {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        await supabase.auth.signInAnonymously();
        return false;
      }
      return true;
    }

    async function loadCart() {
      setIsLoading(true);
      try {
        // Brief delay to allow the anonymous sign-in cookie to propagate before
        // the server action reads the session.
        await new Promise((r) => setTimeout(r, 100));
        const dbItems = await getCartItems();
        if (!cancelled) setItems(dbItems);
      } catch (err) {
        console.error("loadCart error:", err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    ensureSession().then((hadSession) => {
      if (hadSession) loadCart();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        // Clear the outgoing user's cart from state immediately, then
        // re-establish a fresh anonymous session so guest cart flows keep
        // working — the SIGNED_IN event that fires from it is what
        // triggers loadCart() below for that session's (empty) cart.
        setItems([]);
        supabase.auth.signInAnonymously();
      } else if (event === "SIGNED_IN") {
        loadCart();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  // ── 3. addItem — optimistic then server action ───────────────────────────────
  const addItem = useCallback(
    (
      product: Product,
      variantId: number | null,
      quantity: number,
      specialNote: string,
      customizations: SelectedCustomizations,
      options?: { openDrawer?: boolean }
    ) => {
      const cartItemId = makeCartItemId(product.id, variantId);

      // Snapshot for rollback
      setItems((prev) => {
        const existingIndex = prev.findIndex((i) => i.cartItemId === cartItemId);

        if (existingIndex > -1) {
          const updated = [...prev];
          const maxStock = getMaxStock(updated[existingIndex].product, variantId);
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: Math.min(
              updated[existingIndex].quantity + quantity,
              maxStock
            ),
            specialNote: specialNote || updated[existingIndex].specialNote,
          };
          return updated;
        }

        return [
          ...prev,
          {
            id: "", // placeholder — filled by SA response below
            product,
            variantId,
            quantity: Math.min(quantity, getMaxStock(product, variantId)),
            specialNote,
            customizations,
            cartItemId,
          },
        ];
      });

      if (options?.openDrawer !== false) setIsOpen(true);

      // Fire the server action in the background
      startTransition(async () => {
        const { id: dbId, error } = await addCartItem(
          product.id,
          variantId,
          quantity,
          specialNote
        );

        if (error) {
          console.error("addItem SA failed:", error);
          // Rollback: remove the optimistic item or decrement quantity
          setItems((prev) => {
            const idx = prev.findIndex((i) => i.cartItemId === cartItemId);
            if (idx === -1) return prev;
            const item = prev[idx];
            if (item.quantity <= quantity) {
              return prev.filter((_, i) => i !== idx);
            }
            const updated = [...prev];
            updated[idx] = { ...item, quantity: item.quantity - quantity };
            return updated;
          });
          return;
        }

        // Fill in the real DB uuid on the optimistic item
        if (dbId) {
          setItems((prev) =>
            prev.map((i) =>
              i.cartItemId === cartItemId && i.id === "" ? { ...i, id: dbId } : i
            )
          );
        }
      });
    },
    []
  );

  // ── 4. removeItem — optimistic then server action ────────────────────────────
  const removeItem = useCallback((cartItemId: string) => {
    let removedItem: CartItem | undefined;

    setItems((prev) => {
      removedItem = prev.find((i) => i.cartItemId === cartItemId);
      return prev.filter((i) => i.cartItemId !== cartItemId);
    });

    if (!removedItem?.id) return; // nothing in DB yet

    const dbId = removedItem.id;
    startTransition(async () => {
      const { error } = await removeCartItem(dbId);
      if (error) {
        // Rollback
        console.error("removeItem SA failed:", error);
        if (removedItem) {
          setItems((prev) => [...prev, removedItem!]);
        }
      }
    });
  }, []);

  // ── 4b. removeItems — bulk, awaited (see interface doc above) ────────────────
  const removeItems = useCallback(async (cartItemIds: string[]) => {
    const idSet = new Set(cartItemIds);
    let removedItems: CartItem[] = [];

    setItems((prev) => {
      removedItems = prev.filter((i) => idSet.has(i.cartItemId));
      return prev.filter((i) => !idSet.has(i.cartItemId));
    });

    const dbIds = removedItems.map((i) => i.id).filter(Boolean);
    if (dbIds.length === 0) return;

    const { error } = await removeCartItems(dbIds);
    if (error) {
      console.error("removeItems SA failed:", error);
      // Rollback everything we optimistically removed.
      setItems((prev) => [...prev, ...removedItems]);
    }
  }, []);

  // ── 5. updateQuantity — optimistic then server action ────────────────────────
  const updateQuantity = useCallback(
    (cartItemId: string, quantity: number) => {
      if (quantity < 1) {
        removeItem(cartItemId);
        return;
      }

      let prevItem: CartItem | undefined;

      setItems((prev) =>
        prev.map((i) => {
          if (i.cartItemId !== cartItemId) return i;
          prevItem = i;
          const maxStock = getMaxStock(i.product, i.variantId);
          return { ...i, quantity: Math.min(quantity, maxStock) };
        })
      );

      if (!prevItem?.id) return;

      const dbId = prevItem.id;
      const prevQty = prevItem.quantity;

      startTransition(async () => {
        const { error } = await updateCartItemQuantity(dbId, quantity);
        if (error) {
          console.error("updateQuantity SA failed:", error);
          // Rollback
          setItems((prev) =>
            prev.map((i) =>
              i.cartItemId === cartItemId ? { ...i, quantity: prevQty } : i
            )
          );
        }
      });
    },
    [removeItem]
  );

  // ── 6. clearCart — optimistic then server action ─────────────────────────────
  const clearCart = useCallback(() => {
    const snapshot = items;
    setItems([]);

    startTransition(async () => {
      const { error } = await clearCartItems();
      if (error) {
        console.error("clearCart SA failed:", error);
        setItems(snapshot);
      }
    });
  }, [items]);

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + getItemPricing(item).effectivePrice * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        isLoading,
        openCart,
        closeCart,
        addItem,
        removeItem,
        removeItems,
        updateQuantity,
        clearCart,
        totalItems,
        subtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
