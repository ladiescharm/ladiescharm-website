"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ArrowUpDown } from "lucide-react";

const SORT_OPTIONS = [
  { value: "relevance",       label: "Relevance" },
  { value: "price_asc",       label: "Price: Low → High" },
  { value: "price_desc",      label: "Price: High → Low" },
  { value: "rating_desc",     label: "Highest Rated" },
  { value: "reviews_desc",    label: "Most Reviews" },
  { value: "popularity_desc", label: "Most Popular" },
  { value: "stock_desc",      label: "Highest Stock" },
] as const;

export function CategorySortDropdown() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get("sort") || "relevance";
  const currentLabel = SORT_OPTIONS.find((o) => o.value === currentSort)?.label ?? "Sort";

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(searchParams);
    if (e.target.value === "relevance") {
      params.delete("sort");
    } else {
      params.set("sort", e.target.value);
    }
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="relative flex items-center gap-1.5 shrink-0">
      <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground pointer-events-none shrink-0" />
      <span className="text-sm text-muted-foreground whitespace-nowrap hidden sm:inline">
        {currentLabel}
      </span>
      <select
        id="sort"
        value={currentSort}
        onChange={handleSortChange}
        aria-label="Sort products"
        className="absolute inset-0 opacity-0 w-full cursor-pointer text-sm"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
