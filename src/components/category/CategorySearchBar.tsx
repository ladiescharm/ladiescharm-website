"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import {
  useProductSuggestions,
  ProductSearchSuggestions,
} from "@/components/search/ProductSearchSuggestions";

interface CategorySearchBarProps {
  categoryName: string;
  categorySlug?: string;
  initialQuery?: string;
  placeholder?: string;
}

export function CategorySearchBar({
  categoryName,
  categorySlug,
  initialQuery = "",
  placeholder,
}: CategorySearchBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);

  const urlQuery = searchParams.get("q") ?? initialQuery;
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
  const [query, setQuery] = useState(urlQuery);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    setQuery(urlQuery);
    setDropdownOpen(false);
    setActiveIndex(-1);
  }

  const { suggestions, total, hasResultForQuery } = useProductSuggestions(
    query,
    categorySlug,
    dropdownOpen
  );

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [dropdownOpen]);

  const navigateWithQuery = (rawValue: string) => {
    const params = new URLSearchParams(searchParams);
    const trimmed = rawValue.trim();
    if (trimmed) {
      params.set("q", trimmed);
    } else {
      params.delete("q");
    }
    params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    setActiveIndex(-1);
    navigateWithQuery(query);
  };

  const handleClear = () => {
    setQuery("");
    setDropdownOpen(false);
    setActiveIndex(-1);
    if (searchParams.get("q")) {
      navigateWithQuery("");
    }
  };

  const trimmed = query.trim();

  return (
    <div ref={containerRef} className="flex-1 min-w-0">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
        <input
          type="search"
          enterKeyHint="search"
          value={query}
          onFocus={() => {
            if (query.trim()) setDropdownOpen(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setActiveIndex(-1);
            setDropdownOpen(Boolean(val.trim()));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && suggestions.length > 0) {
              e.preventDefault();
              setDropdownOpen(true);
              setActiveIndex((prev) => (prev + 1) % suggestions.length);
            } else if (e.key === "ArrowUp" && suggestions.length > 0) {
              e.preventDefault();
              setDropdownOpen(true);
              setActiveIndex((prev) =>
                prev <= 0 ? suggestions.length - 1 : prev - 1
              );
            } else if (
              e.key === "Enter" &&
              dropdownOpen &&
              activeIndex >= 0 &&
              suggestions[activeIndex]
            ) {
              e.preventDefault();
              setDropdownOpen(false);
              setActiveIndex(-1);
              router.push(`/product/${suggestions[activeIndex].slug}`);
            } else if (e.key === "Escape") {
              if (dropdownOpen) {
                e.preventDefault();
                setDropdownOpen(false);
                setActiveIndex(-1);
              } else if (query) {
                e.preventDefault();
                handleClear();
              }
            }
          }}
          placeholder={placeholder ?? `Search in ${categoryName}…`}
          className="w-full h-9 pl-9 pr-8 text-sm bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-1 p-1 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </form>

      {dropdownOpen && (
        <ProductSearchSuggestions
          query={query}
          suggestions={suggestions}
          total={total}
          hasResultForQuery={hasResultForQuery}
          activeIndex={activeIndex}
          onHoverIndex={setActiveIndex}
          onSelectProduct={() => {
            setDropdownOpen(false);
            setActiveIndex(-1);
          }}
          onViewAll={() => {
            setDropdownOpen(false);
            setActiveIndex(-1);
            navigateWithQuery(query);
          }}
          allProductsHref={
            categorySlug && trimmed
              ? `/shop?q=${encodeURIComponent(trimmed)}`
              : undefined
          }
          className="absolute inset-x-0 top-full mt-1.5 z-50"
        />
      )}
    </div>
  );
}
