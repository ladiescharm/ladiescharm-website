"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatPrice } from "@/lib/utils";
import type { ProductSuggestion } from "@/lib/search";

const SUGGESTION_DEBOUNCE_MS = 180;

export function useProductSuggestions(
  query: string,
  categorySlug?: string,
  enabled = true
) {
  const trimmed = query.trim();
  const scope = categorySlug && categorySlug !== "all" ? categorySlug : "";

  const [result, setResult] = useState<{
    query: string;
    scope: string;
    suggestions: ProductSuggestion[];
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!enabled || !trimmed) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: trimmed, limit: "6" });
        if (scope) {
          params.set("category", scope);
        }
        const res = await fetch(`/api/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          suggestions?: ProductSuggestion[];
          total?: number;
        };
        if (!controller.signal.aborted) {
          setResult({
            query: trimmed,
            scope,
            suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
            total: typeof data.total === "number" ? data.total : 0,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }, SUGGESTION_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, scope, enabled]);

  if (!enabled || !trimmed) {
    return {
      suggestions: [] as ProductSuggestion[],
      total: 0,
      hasResultForQuery: false,
    };
  }

  const sameScopeResult = result && result.scope === scope ? result : null;
  const hasResultForQuery = sameScopeResult?.query === trimmed;
  const suggestions = sameScopeResult?.suggestions ?? [];
  const total = hasResultForQuery ? (sameScopeResult?.total ?? 0) : suggestions.length;

  return { suggestions, total, hasResultForQuery };
}

interface ProductSearchSuggestionsProps {
  query: string;
  suggestions: ProductSuggestion[];
  total: number;
  hasResultForQuery: boolean;
  activeIndex: number;
  onHoverIndex: (idx: number) => void;
  onSelectProduct: () => void;
  onViewAll: () => void;
  allProductsHref?: string;
  className?: string;
}

export function ProductSearchSuggestions({
  query,
  suggestions,
  total,
  hasResultForQuery,
  activeIndex,
  onHoverIndex,
  onSelectProduct,
  onViewAll,
  allProductsHref,
  className,
}: ProductSearchSuggestionsProps) {
  const trimmed = query.trim();
  if (!trimmed) return null;
  if (suggestions.length === 0 && !hasResultForQuery) return null;

  return (
    <div
      role="listbox"
      aria-label="Product suggestions"
      className={cn(
        "rounded-xl border border-border bg-popover text-popover-foreground shadow-lg overflow-hidden max-h-[70vh] overflow-y-auto",
        className
      )}
    >
      {suggestions.length > 0 ? (
        <>
          <div className="divide-y divide-border/40">
            {suggestions.map((item, idx) => (
              <Link
                key={item.id}
                href={`/product/${item.slug}`}
                role="option"
                aria-selected={idx === activeIndex}
                onMouseEnter={() => onHoverIndex(idx)}
                onClick={onSelectProduct}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 transition-colors",
                  idx === activeIndex ? "bg-muted/60" : "hover:bg-muted/40"
                )}
              >
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary ring-1 ring-border/40">
                  {item.image ? (
                    <ProductImage
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="44px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <span className="font-heading text-base text-primary/40 select-none">
                        {item.name.charAt(0)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {item.name}
                  </p>
                  {item.categoryName && (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {item.categoryName}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  {item.salePrice != null && item.salePrice < item.price ? (
                    <>
                      <p className="text-xs font-semibold text-primary tabular-nums">
                        {formatPrice(item.salePrice)}
                      </p>
                      <p className="text-[11px] text-muted-foreground line-through tabular-nums">
                        {formatPrice(item.price)}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs font-semibold text-primary tabular-nums">
                      {formatPrice(item.price)}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="flex w-full items-center justify-between border-t border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs font-medium text-primary hover:bg-muted/50 transition-colors"
          >
            <span className="truncate">
              {hasResultForQuery
                ? `View all ${total} result${total === 1 ? "" : "s"} for "${trimmed}"`
                : `View all results for "${trimmed}"`}
            </span>
            <ArrowRight className="ml-2 h-3.5 w-3.5 shrink-0" />
          </button>
        </>
      ) : (
        <div className="px-4 py-4 text-center space-y-2">
          <p className="text-sm text-muted-foreground">
            No products found for &ldquo;{trimmed}&rdquo;
          </p>
          {allProductsHref && (
            <Link
              href={allProductsHref}
              onClick={onSelectProduct}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Search all products
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
