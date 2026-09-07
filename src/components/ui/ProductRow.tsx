"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { getItemPricing } from "@/lib/item-pricing";
import type { CartItem } from "@/lib/types";
import { ProductImage } from "@/components/ui/ProductImage";

interface ProductRowProps {
  image?: string | null;
  /** Product label. Optional when `item` is provided (taken from the item). */
  name?: string;
  slug?: string | null;
  /** Borderless, less padded row for dense lists. */
  variant?: "default" | "compact";
  /** Cart line: renders the variant price row, customizations and note. */
  item?: CartItem;
  /** Left-most slot (e.g. selection checkbox). */
  leading?: ReactNode;
  /** When provided, renders a selection checkbox on the image; clicking the image toggles it. */
  selected?: boolean;
  onSelectedChange?: () => void;
  /** Whether to show the "Save Rs. X" text when the item has a discount. */
  showSavings?: boolean;
  /** Right-most slot (e.g. line total). */
  actions?: ReactNode;
  /** Extra props for the name link (target, onClick, rel…). */
  linkProps?: AnchorHTMLAttributes<HTMLAnchorElement>;
  /** Dims the whole row (used for deselected rows). */
  muted?: boolean;
  className?: string;
  /** Extra rows below the product info (notes-in-form, …). */
  children?: ReactNode;
  /** Renders the shared quantity stepper when provided. */
  quantity?: number;
  minQuantity?: number;
  maxQuantity?: number;
  onQuantityChange?: (next: number) => void;
  /** Renders the shared remove button when provided. */
  onRemove?: () => void;
}

/** Floor so a one-line row doesn't shrink the thumbnail down to nothing. */
const MIN_IMAGE_SIZE = 80;

export function ProductRow({
  image,
  name,
  slug,
  item,
  leading,
  actions,
  linkProps,
  muted,
  variant = "default",
  className = "",
  children,
  quantity,
  minQuantity = 1,
  maxQuantity,
  onQuantityChange,
  onRemove,
  selected,
  onSelectedChange,
  showSavings = false,
}: ProductRowProps) {
  const productName = item ? item.product.name : (name ?? "");
  const productSlug = slug ?? (item ? item.product.slug : undefined);
  const productImage =
    image ??
    (item
      ? (item.product.variants.find((v) => v.id === item.variantId)?.images[0] ??
        item.product.images[0])
      : undefined);

  const selectable = selected !== undefined && !!onSelectedChange;

  // Measure the info column's actual rendered height and size the (square)
  // image to match it. A pure-CSS aspect-ratio + flex-stretch combo can't
  // reliably resolve "square AND matches a sibling's dynamic height" in one
  // layout pass across browsers, so we measure instead.
  const infoRef = useRef<HTMLDivElement>(null);
  const [imageSize, setImageSize] = useState(
    variant === "compact" ? 40 : MIN_IMAGE_SIZE
  );

  useEffect(() => {
    const el = infoRef.current;
    if (!el) return;

    const updateSize = () =>
      setImageSize(
        Math.max(Math.round(el.offsetHeight), variant === "compact" ? 40 : MIN_IMAGE_SIZE)
      );

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [item, quantity, children, variant]);

  const nameElement = productSlug ? (
    <Link
      href={`/product/${productSlug}`}
      className={`block max-w-full font-heading font-semibold leading-snug text-foreground truncate min-w-0 transition-colors hover:text-primary ${variant === "compact" ? "text-[13px]" : "text-[15px]"
        }`}
      {...linkProps}
    >
      {productName}
    </Link>
  ) : (
    <span className={`block max-w-full font-heading font-semibold leading-snug text-foreground truncate min-w-0 ${variant === "compact" ? "text-[13px]" : "text-[15px]"
      }`}>
      {productName}
    </span>
  );

  let body: ReactNode = children;

  if (item) {
    const { effectivePrice, originalPrice } = getItemPricing(item);
    const savings =
      originalPrice && originalPrice > effectivePrice
        ? (originalPrice - effectivePrice) * item.quantity
        : 0;
    const customizations = Object.entries(item.customizations)
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([, value]) => value);

    body = (
      <>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <p className={`font-semibold text-primary tabular-nums ${variant === "compact" ? "text-xs" : "text-sm"
            }`}>
            {formatPrice(effectivePrice)}
          </p>
          {originalPrice && (
            <p className="text-xs text-muted-foreground line-through tabular-nums">
              {formatPrice(originalPrice)}
            </p>
          )}
          {showSavings && savings > 0 && (
            <p className="text-[11px] font-medium text-success">
              Save {formatPrice(savings)}
            </p>
          )}
        </div>

        {customizations.length > 0 && (
          <p className="text-xs text-muted-foreground truncate capitalize">
            {customizations.map(([key, value]) => `${key}: ${value}`).join(", ")}
          </p>
        )}

        {item.specialNote && (
          <p className="text-xs text-muted-foreground italic line-clamp-2 border-l-2 border-border/70 pl-2">
            {item.specialNote}
          </p>
        )}

        {quantity !== undefined && !onQuantityChange && (
          <p className="text-xs text-muted-foreground">
            Qty: <span className="font-semibold tabular-nums">{quantity}</span>
          </p>
        )}

        {quantity !== undefined && onQuantityChange && (

          <div className="inline-flex items-center gap-0.5 rounded-full border border-border bg-muted/40 p-0.5 w-fit">
            <button
              onClick={() => onQuantityChange?.(quantity - 1)}
              disabled={!onQuantityChange || quantity <= minQuantity}
              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full text-foreground hover:bg-card transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              aria-label="Decrease quantity"
            >
              <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
            <span className="w-7 sm:w-8 text-center text-sm font-semibold tabular-nums">
              {quantity}
            </span>
            <button
              onClick={() => onQuantityChange?.(quantity + 1)}
              disabled={
                !onQuantityChange ||
                (maxQuantity !== undefined && quantity >= maxQuantity)
              }
              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full text-foreground hover:bg-card transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              aria-label="Increase quantity"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        )}

        {children}
      </>
    );
  }

  return (
    <div
      className={`flex gap-3 sm:gap-4 min-w-0 items-center ${variant === "compact" ? "px-4 py-2" : "p-2 rounded-2xl border border-border/60"} ${className}`}
    >
      {leading}
      <div
        className={`relative shrink-0 ${selectable ? "cursor-pointer select-none touch-manipulation" : ""}`}
        onClick={selectable ? onSelectedChange : undefined}
        role={selectable ? "checkbox" : undefined}
        aria-checked={selectable ? selected : undefined}
        aria-label={selectable ? `Select ${productName}` : undefined}
        tabIndex={selectable ? 0 : undefined}
        onKeyDown={
          selectable
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectedChange?.();
                }
              }
            : undefined
        }
      >
        <div
          style={{ width: imageSize, height: imageSize }}
          className={`relative overflow-hidden ring-1 ring-inset ring-border/50 pointer-events-none select-none ${variant === "compact" ? "rounded-lg bg-secondary" : "rounded-xl bg-secondary"
            } ${muted ? "opacity-50" : ""}`}
        >
          {productImage ? (
            <ProductImage
              src={productImage}
              alt={productName}
              fill
              sizes="96px"
              className="object-cover pointer-events-none select-none"
              draggable={false}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
              <span className="font-heading text-2xl font-semibold text-muted-foreground/40">
                {productName.charAt(0)}
              </span>
            </div>
          )}
        </div>
        {selectable && (
          <div
            className={`absolute z-10 pointer-events-none rounded-full flex items-center justify-center transition-colors ${
              variant === "compact" ? "top-1 left-1 size-4" : "top-1.5 left-1.5 size-5"
            } ${
              selected
                ? "bg-primary text-primary-foreground border-2 border-primary"
                : "bg-background/60 border-2 border-primary/50 text-transparent"
            }`}
            aria-hidden="true"
          >
            {selected && (
              <Check
                className={variant === "compact" ? "size-2.5 stroke-[3]" : "size-3 stroke-[3]"}
              />
            )}
          </div>
        )}
      </div>
      <div ref={infoRef} className={`flex-1 min-w-0 flex flex-col gap-1.5 ${muted ? "opacity-50" : ""}`}>
        <div className="flex items-start justify-between gap-2 min-w-0">
          {nameElement}
          {onRemove && (
            <button
              onClick={onRemove}
              className="p-1.5 -mr-1.5 -mt-1 text-muted-foreground/70 hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
              aria-label="Remove item"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
        {body}
      </div>
      {actions && <div className={`shrink-0 ${muted ? "opacity-50" : ""}`}>{actions}</div>}
    </div>
  );
}