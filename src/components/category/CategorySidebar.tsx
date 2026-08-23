"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Grid,
  SlidersHorizontal,
  PackageCheck,
  RotateCcw,
  Check,
  ChevronRight,
  Filter,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import type { Category } from "@/lib/types";

import type { CategoryWithSubs } from "@/lib/types";
export type { CategoryWithSubs };

interface CategorySidebarProps {
  categoriesWithSubs: CategoryWithSubs[];
  currentSlug: string;
  parentCategoryId: number | null;
  minCategoryPrice: number;
  maxCategoryPrice: number;
}

export function CategorySidebar({
  categoriesWithSubs,
  currentSlug,
  parentCategoryId,
  minCategoryPrice,
  maxCategoryPrice,
}: CategorySidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isAllProducts = currentSlug === "all";

  // Search params state
  const queryMinPrice = searchParams.get("minPrice") ?? "";
  const queryMaxPrice = searchParams.get("maxPrice") ?? "";
  const currentStock = searchParams.get("stock") ?? "all";

  // Effective bounds dynamically calculated from actual product prices
  const effectiveMaxPrice =
    maxCategoryPrice > minCategoryPrice
      ? maxCategoryPrice
      : minCategoryPrice > 0
      ? minCategoryPrice
      : 100;

  // Dynamically calculate 3 quick price range tiers based on category price span
  const priceSpan = effectiveMaxPrice - minCategoryPrice;
  const dynamicPresets = (() => {
    if (priceSpan <= 0) return [];
    const rawStep = priceSpan / 3;
    const roundStep = (val: number) => {
      if (val >= 1000) return Math.round(val / 100) * 100;
      if (val >= 100) return Math.round(val / 50) * 50;
      return Math.round(val / 10) * 10;
    };
    const tier1Cutoff = roundStep(minCategoryPrice + rawStep);
    const tier2Cutoff = roundStep(minCategoryPrice + rawStep * 2);

    if (
      tier1Cutoff <= minCategoryPrice ||
      tier2Cutoff <= tier1Cutoff ||
      tier2Cutoff >= effectiveMaxPrice
    ) {
      const mid = roundStep(minCategoryPrice + priceSpan / 2);
      return [
        { label: `Under Rs. ${mid}`, min: "", max: mid.toString() },
        { label: `Rs. ${mid}+`, min: mid.toString(), max: "" },
      ];
    }

    return [
      { label: `Under Rs. ${tier1Cutoff}`, min: "", max: tier1Cutoff.toString() },
      {
        label: `Rs. ${tier1Cutoff}–${tier2Cutoff}`,
        min: tier1Cutoff.toString(),
        max: tier2Cutoff.toString(),
      },
      { label: `Rs. ${tier2Cutoff}+`, min: tier2Cutoff.toString(), max: "" },
    ];
  })();

  // Local price input state
  const [minInput, setMinInput] = useState(queryMinPrice);
  const [maxInput, setMaxInput] = useState(queryMaxPrice);

  // Local state for shadcn Slider range
  const [sliderValue, setSliderValue] = useState<[number, number]>(() => {
    const minVal = queryMinPrice ? Math.max(minCategoryPrice, Number(queryMinPrice)) : minCategoryPrice;
    const maxVal = queryMaxPrice ? Math.min(effectiveMaxPrice, Number(queryMaxPrice)) : effectiveMaxPrice;
    return [minVal, maxVal];
  });

  // Expand / collapse state for categories
  const [expandedCatIds, setExpandedCatIds] = useState<Set<number>>(() => {
    const initial = new Set<number>();
    categoriesWithSubs.forEach((cat) => {
      const isMainActive = cat.slug === currentSlug;
      const isParentActive = cat.id === parentCategoryId;
      const isSubActive = cat.subs?.some((s) => s.slug === currentSlug);
      if (isMainActive || isParentActive || isSubActive) {
        initial.add(cat.id);
      }
    });
    return initial;
  });

  useEffect(() => {
    const minVal = queryMinPrice ? Math.max(minCategoryPrice, Number(queryMinPrice)) : minCategoryPrice;
    const maxVal = queryMaxPrice ? Math.min(effectiveMaxPrice, Number(queryMaxPrice)) : effectiveMaxPrice;
    setSliderValue([minVal, maxVal]);
    setMinInput(queryMinPrice);
    setMaxInput(queryMaxPrice);
  }, [queryMinPrice, queryMaxPrice, minCategoryPrice, effectiveMaxPrice]);

  useEffect(() => {
    setExpandedCatIds((prev) => {
      const next = new Set(prev);
      categoriesWithSubs.forEach((cat) => {
        const isMainActive = cat.slug === currentSlug;
        const isParentActive = cat.id === parentCategoryId;
        const isSubActive = cat.subs?.some((s) => s.slug === currentSlug);
        if (isMainActive || isParentActive || isSubActive) {
          next.add(cat.id);
        }
      });
      return next;
    });
  }, [currentSlug, parentCategoryId, categoriesWithSubs]);

  const toggleExpand = (catId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setExpandedCatIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) {
        next.delete(catId);
      } else {
        next.add(catId);
      }
      return next;
    });
  };

  const updateParams = (newParams: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(newParams).forEach(([key, value]) => {
      if (value === null || value === "") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleApplyPrice = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateParams({
      minPrice: minInput ? minInput.trim() : null,
      maxPrice: maxInput ? maxInput.trim() : null,
    });
  };

  const handleStockChange = (value: string) => {
    updateParams({
      stock: value === "all" ? null : value,
    });
  };

  const handleClearAllFilters = () => {
    setMinInput("");
    setMaxInput("");
    setSliderValue([minCategoryPrice, effectiveMaxPrice]);
    const params = new URLSearchParams(searchParams);
    params.delete("minPrice");
    params.delete("maxPrice");
    params.delete("stock");
    params.delete("q");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  const hasActiveFilters =
    Boolean(queryMinPrice) ||
    Boolean(queryMaxPrice) ||
    (currentStock !== "all" && currentStock !== "") ||
    Boolean(searchParams.get("q"));

  return (
    <aside className="space-y-6 max-h-[calc(100vh-2rem)] overflow-y-auto scrollbar-thin pr-1 pb-6 select-none">
      {/* Active Filters Summary Header (if filters applied) */}
      {hasActiveFilters && (
        <div className="bg-blush/30 rounded-2xl p-4 border border-rose-petal/20">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-rose-petal" />
              Active Filters
            </span>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-xs text-rose-petal hover:text-velvet font-medium flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {queryMinPrice && (
              <span className="text-[11px] bg-white border border-border/60 text-charcoal px-2 py-0.5 rounded-md shadow-2xs">
                Min: Rs. {queryMinPrice}
              </span>
            )}
            {queryMaxPrice && (
              <span className="text-[11px] bg-white border border-border/60 text-charcoal px-2 py-0.5 rounded-md shadow-2xs">
                Max: Rs. {queryMaxPrice}
              </span>
            )}
            {currentStock === "in_stock" && (
              <span className="text-[11px] bg-white border border-border/60 text-emerald-700 px-2 py-0.5 rounded-md shadow-2xs font-medium">
                In Stock Only
              </span>
            )}
            {currentStock === "out_of_stock" && (
              <span className="text-[11px] bg-white border border-border/60 text-rose-700 px-2 py-0.5 rounded-md shadow-2xs font-medium">
                Out of Stock
              </span>
            )}
            {searchParams.get("q") && (
              <span className="text-[11px] bg-white border border-border/60 text-charcoal px-2 py-0.5 rounded-md shadow-2xs italic">
                &ldquo;{searchParams.get("q")}&rdquo;
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── 1. Categories Section (Seamless & Expandable) ───────────────────── */}
      <div className="pb-6 border-b border-border/40 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-border/30">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-rose-petal" />
            Categories
          </h3>
          <Link
            href="/category/all"
            className={`text-xs px-2.5 py-1 rounded-lg transition-colors ${
              isAllProducts
                ? "bg-rose-petal/10 text-rose-petal font-semibold"
                : "text-muted-foreground hover:text-charcoal hover:bg-champagne/50"
            }`}
          >
            View All
          </Link>
        </div>

        {/* Clean expandable list */}
        <div className="space-y-1">
          {categoriesWithSubs.map((cat) => {
            const isMainActive =
              !isAllProducts && (cat.slug === currentSlug || cat.id === parentCategoryId);
            const isCurrentMain = !isAllProducts && cat.slug === currentSlug;
            const subs = cat.subs || [];
            const hasSubs = subs.length > 0;
            const isExpanded = expandedCatIds.has(cat.id);

            return (
              <div key={cat.id} className="space-y-0.5">
                <div className="flex items-center justify-between group">
                  <Link
                    href={`/category/${cat.slug}`}
                    className={`flex-1 py-1.5 px-2.5 text-sm rounded-lg transition-all ${
                      isCurrentMain
                        ? "bg-rose-petal/10 text-rose-petal font-semibold"
                        : isMainActive
                        ? "text-charcoal font-medium bg-champagne/40"
                        : "text-charcoal hover:bg-blush/40 hover:text-rose-petal"
                    }`}
                  >
                    {cat.name}
                  </Link>

                  {hasSubs && (
                    <button
                      type="button"
                      onClick={(e) => toggleExpand(cat.id, e)}
                      className="p-1 text-muted-foreground hover:text-rose-petal hover:bg-blush/40 rounded-md transition-colors ml-1"
                      aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isExpanded ? "rotate-90 text-rose-petal" : ""
                        }`}
                      />
                    </button>
                  )}
                </div>

                {/* Subcategories list ONLY visible when expanded */}
                {hasSubs && isExpanded && (
                  <div className="pl-3.5 space-y-0.5 my-0.5">
                    {subs.map((sub) => {
                      const isSubActive = sub.slug === currentSlug;
                      return (
                        <Link
                          key={sub.id}
                          href={`/category/${sub.slug}`}
                          className={`block py-1 px-2.5 text-xs rounded-md transition-all ${
                            isSubActive
                              ? "bg-rose-petal/10 text-rose-petal font-semibold"
                              : "text-muted-foreground hover:text-charcoal hover:bg-blush/30"
                          }`}
                        >
                          {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 2. Price Range Filter Section ───────────────────────────────────── */}
      <div className="pb-6 border-b border-border/40 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5 pb-2 border-b border-border/30">
          <SlidersHorizontal className="w-3.5 h-3.5 text-rose-petal" />
          Price Range (PKR)
        </h3>

        {/* Shadcn Range Slider */}
        <div className="pt-2 pb-1 px-1">
          <Slider
            value={sliderValue}
            min={minCategoryPrice}
            max={effectiveMaxPrice}
            step={10}
            onValueChange={(val) => {
              const [newMin, newMax] = val as [number, number];
              setSliderValue([newMin, newMax]);
              setMinInput(newMin === minCategoryPrice ? "" : newMin.toString());
              setMaxInput(newMax === effectiveMaxPrice ? "" : newMax.toString());
            }}
            onValueCommit={(val) => {
              const [newMin, newMax] = val as [number, number];
              updateParams({
                minPrice: newMin === minCategoryPrice ? null : newMin.toString(),
                maxPrice: newMax === effectiveMaxPrice ? null : newMax.toString(),
              });
            }}
          />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2 font-medium">
            <span>Rs. {sliderValue[0].toLocaleString()}</span>
            <span>Rs. {sliderValue[1].toLocaleString()}</span>
          </div>
        </div>

        <form onSubmit={handleApplyPrice} className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                Min Price
              </label>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground select-none">
                  Rs.
                </span>
                <input
                  type="number"
                  min="0"
                  placeholder={minCategoryPrice.toString()}
                  value={minInput}
                  onChange={(e) => {
                    setMinInput(e.target.value);
                    const parsed = Number(e.target.value);
                    if (!isNaN(parsed) && e.target.value !== "") {
                      setSliderValue([parsed, sliderValue[1]]);
                    }
                  }}
                  className="w-full h-8 pl-9 pr-2 text-xs rounded-lg border border-border/60 bg-white text-charcoal focus:outline-none focus:border-rose-petal focus:ring-1 focus:ring-rose-petal/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                Max Price
              </label>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground select-none">
                  Rs.
                </span>
                <input
                  type="number"
                  min="0"
                  placeholder={effectiveMaxPrice.toString()}
                  value={maxInput}
                  onChange={(e) => {
                    setMaxInput(e.target.value);
                    const parsed = Number(e.target.value);
                    if (!isNaN(parsed) && e.target.value !== "") {
                      setSliderValue([sliderValue[0], parsed]);
                    }
                  }}
                  className="w-full h-8 pl-9 pr-2 text-xs rounded-lg border border-border/60 bg-white text-charcoal focus:outline-none focus:border-rose-petal focus:ring-1 focus:ring-rose-petal/20"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-1.5 text-xs font-semibold text-white bg-rose-petal hover:bg-velvet rounded-lg shadow-2xs transition-colors"
            >
              Apply Filter
            </button>
            {(queryMinPrice || queryMaxPrice) && (
              <button
                type="button"
                onClick={() => {
                  setMinInput("");
                  setMaxInput("");
                  setSliderValue([minCategoryPrice, effectiveMaxPrice]);
                  updateParams({ minPrice: null, maxPrice: null });
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-charcoal bg-champagne/40 rounded-lg transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {/* Dynamic quick price presets */}
        {dynamicPresets.length > 0 && (
          <div className="pt-2">
            <span className="block text-[10px] uppercase font-semibold text-muted-foreground tracking-wider mb-1.5">
              Quick Ranges
            </span>
            <div className="flex flex-wrap gap-1">
              {dynamicPresets.map((preset) => {
                const isSelected =
                  queryMinPrice === preset.min && queryMaxPrice === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setMinInput(preset.min);
                      setMaxInput(preset.max);
                      setSliderValue([
                        preset.min ? Number(preset.min) : minCategoryPrice,
                        preset.max ? Number(preset.max) : effectiveMaxPrice,
                      ]);
                      updateParams({
                        minPrice: preset.min || null,
                        maxPrice: preset.max || null,
                      });
                    }}
                    className={`text-[11px] px-2 py-0.5 rounded-md transition-colors ${
                      isSelected
                        ? "bg-rose-petal text-white font-medium"
                        : "bg-champagne/40 text-charcoal/80 hover:bg-blush/40 hover:text-rose-petal"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── 3. Stock Availability Filter Section ────────────────────────────── */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5 pb-2 border-b border-border/30">
          <PackageCheck className="w-3.5 h-3.5 text-rose-petal" />
          Availability
        </h3>

        <div className="space-y-1.5">
          {[
            { id: "all", label: "All Items", hint: "In stock & out of stock" },
            { id: "in_stock", label: "In Stock Only", hint: "Ready to ship" },
            { id: "out_of_stock", label: "Out of Stock Only", hint: "Currently unavailable" },
          ].map((option) => {
            const isSelected = currentStock === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleStockChange(option.id)}
                className={`w-full flex items-center justify-between py-2 px-3 text-xs rounded-xl transition-all border ${
                  isSelected
                    ? "bg-rose-petal/10 border-rose-petal/40 text-rose-petal font-semibold shadow-2xs"
                    : "bg-white border-border/40 text-charcoal hover:bg-blush/20 hover:border-border/70"
                }`}
              >
                <div className="text-left">
                  <span>{option.label}</span>
                  <span className="block text-[10px] text-muted-foreground font-normal">
                    {option.hint}
                  </span>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-rose-petal" />}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
