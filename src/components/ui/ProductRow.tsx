import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { getItemPricing } from "@/lib/item-pricing";
import type { CartItem } from "@/lib/types";
import { ProductImage } from "@/components/ui/ProductImage";

interface ProductRowProps {
  image?: string | null;
  /** Product label. Optional when `item` is provided (taken from the item). */
  name?: string;
  slug?: string | null;
  /** Cart line: renders the variant price row, customizations and note. */
  item?: CartItem;
  /** Left-most slot (e.g. selection checkbox). */
  leading?: ReactNode;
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

export function ProductRow({
  image,
  name,
  slug,
  item,
  leading,
  actions,
  linkProps,
  muted,
  className = "",
  children,
  quantity,
  minQuantity = 1,
  maxQuantity,
  onQuantityChange,
  onRemove,
}: ProductRowProps) {
  const productName = item ? item.product.name : (name ?? "");
  const productSlug = slug ?? (item ? item.product.slug : undefined);
  const productImage = image ?? (item ? item.product.images[0] : undefined);

  const nameElement = productSlug ? (
    <Link
      href={`/product/${productSlug}`}
      className="text-sm font-medium text-foreground truncate min-w-0 hover:text-primary transition-colors"
      {...linkProps}
    >
      {productName}
    </Link>
  ) : (
    <span className="text-sm font-medium text-foreground truncate min-w-0">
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm text-primary font-semibold">
            {formatPrice(effectivePrice)}
          </p>
          {originalPrice && (
            <p className="text-xs text-muted-foreground line-through">
              {formatPrice(originalPrice)}
            </p>
          )}
          {savings > 0 && (
            <span className="inline-flex items-center text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5 dark:text-green-300 dark:bg-green-500/15 dark:border-green-500/30">
              You save {formatPrice(savings)}
            </span>
          )}
        </div>

        {customizations.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {customizations.map(([key, value]) => (
              <span
                key={key}
                className="text-xs px-2 py-1 bg-muted/70 rounded-md text-accent-foreground capitalize"
              >
                {key}: {value}
              </span>
            ))}
          </div>
        )}

        {item.specialNote && (
          <p className="text-xs text-muted-foreground italic line-clamp-2">
            Note: {item.specialNote}
          </p>
        )}

        {quantity !== undefined && (
          <div className="flex items-center border border-border rounded-lg w-fit">
            <button
              onClick={() => onQuantityChange?.(quantity - 1)}
              disabled={!onQuantityChange || quantity <= minQuantity}
              className="w-8 h-8 flex items-center justify-center hover:bg-muted transition-colors rounded-l-lg disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Decrease quantity"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-10 text-center text-sm font-medium">
              {quantity}
            </span>
            <button
              onClick={() =>
                onQuantityChange?.(quantity + 1)
              }
              disabled={
                !onQuantityChange ||
                (maxQuantity !== undefined && quantity >= maxQuantity)
              }
              className="w-8 h-8 flex items-center justify-center hover:bg-muted transition-colors rounded-r-lg disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Increase quantity"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}

        {children}
      </>
    );
  }

  return (
    <div
      className={`flex gap-3 min-w-0 items-center p-4 bg-card rounded-2xl border border-border/50 transition-opacity ${
        muted ? "opacity-50" : ""
      } ${className}`}
    >
      {leading}
      <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-linear-to-br from-muted to-secondary shrink-0">
        {productImage ? (
          <ProductImage
            src={productImage}
            alt={productName}
            fill
            sizes="80px"
            className="object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-heading text-3xl text-primary/20">
              {productName.charAt(0)}
            </span>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2 min-w-0">
          {nameElement}
          {onRemove && (
            <button
              onClick={onRemove}
              className="p-1.5 -mr-1.5 -mt-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors shrink-0"
              aria-label="Remove item"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
        {body}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}