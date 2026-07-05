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
  clearCartItems,
} from "@/app/actions/cart";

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
    customizations: SelectedCustomizations
  ) => void;
  removeItem: (cartItemId: string) => void;
  updateQuantity: (cartItemId: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** Stable deduplication key per product+variant combo */
function makeCartItemId(productId: number, variantId: number | null): string {
  return `${productId}__v${variantId ?? 0}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [, startTransition] = useTransition();

  // ── 1. Ensure the user has a session (anonymous if no real account) ──────────
  useEffect(() => {
    const supabase = createClient();

    async function ensureSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        // Sign in anonymously — gives us an auth.uid() so RLS works
        await supabase.auth.signInAnonymously();
      }
    }

    ensureSession();
  }, []);

  // ── 2. Load cart from DB on mount (runs after session is ready) ──────────────
  useEffect(() => {
    let cancelled = false;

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

    loadCart();
    return () => {
      cancelled = true;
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
      customizations: SelectedCustomizations
    ) => {
      const cartItemId = makeCartItemId(product.id, variantId);

      // Snapshot for rollback
      setItems((prev) => {
        const existingIndex = prev.findIndex((i) => i.cartItemId === cartItemId);

        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + quantity,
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
            quantity,
            specialNote,
            customizations,
            cartItemId,
          },
        ];
      });

      setIsOpen(true);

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
          return { ...i, quantity };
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
    (sum, item) => sum + item.product.price * item.quantity,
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
