"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Check, ArrowUpRight } from "lucide-react";
import type { Product, SelectedCustomizations } from "@/lib/types";
import { cn } from "cn";
import { useCart } from "@/components/cart/CartProvider";

interface AddToCartButtonProps {
  product: Product;
  className?: string;
}

export function AddToCartButton({ product, className }: AddToCartButtonProps) {
  const router = useRouter();
  const { addItem } = useCart();
  const [status, setStatus] = useState<"idle" | "added">("idle");

  // Cards can't offer variant selection, so if there's more than one
  // variant we route to the product page instead of adding blind.
  const needsVariant = product.variants.length > 1;

  // For a single-variant product, add it directly with that variant selected.
  const variant = product.variants[0];
  const defaultCustomizations: SelectedCustomizations =
    variant?.options
      ? Object.fromEntries(
        Object.entries(variant.options).map(([k, v]) => [k.toLowerCase(), v])
      )
      : {};

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (needsVariant) {
      router.push(`/product/${product.slug}`);
      return;
    }

    addItem(product, variant?.id ?? null, 1, "", defaultCustomizations);
    setStatus("added");
    setTimeout(() => setStatus("idle"), 1600);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={needsVariant ? "Choose options" : "Add to cart"}
      className={cn(
        "flex items-center justify-center rounded-full bg-card text-foreground shadow-md",
        "transition-all duration-200 hover:bg-primary hover:text-primary-foreground active:scale-90",
        status === "added" && "bg-primary-strong text-primary-strong-foreground hover:bg-primary-strong",
        className
      )}
    >
      {status === "added" ? (
        <Check className="w-4 h-4" />
      ) : needsVariant ? (
        <ArrowUpRight className="w-4 h-4" />
      ) : (
        <Plus className="w-4 h-4" />
      )}
    </button>
  );
}