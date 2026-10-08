"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ui/ProductImage";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  PRODUCT_ISSUE_CHECKS,
  type ProductIssueKey,
} from "@/lib/product-issues";

export interface ProductIssueItem {
  id: number;
  name: string;
  image: string | null;
  issues: { key: ProductIssueKey; label: string; detail?: string }[];
}

/**
 * Toolbar entry point for the catalog issues report. The checks themselves live
 * in lib/product-issues.ts — this only presents and filters them. Items are
 * computed on the server (page.tsx) so the payload is just the flagged rows,
 * not the catalog.
 */
export function ProductIssuesButton({ items }: { items: ProductIssueItem[] }) {
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<ProductIssueKey | "all">("all");

  // Per-type totals for the filter chips, in the checks' declaration order so
  // the chips don't reshuffle as counts change.
  const counts = React.useMemo(() => {
    const tally = new Map<ProductIssueKey, number>();
    for (const item of items) {
      for (const issue of item.issues) {
        tally.set(issue.key, (tally.get(issue.key) ?? 0) + 1);
      }
    }
    return tally;
  }, [items]);

  const present = PRODUCT_ISSUE_CHECKS.filter((c) => counts.has(c.key));
  const shown =
    filter === "all" ? items : items.filter((i) => i.issues.some((x) => x.key === filter));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <AlertTriangle className="w-3.5 h-3.5" />
          Issues
          {items.length > 0 && (
            <Badge variant="destructive" className="tabular-nums">
              {items.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      {/* Wider than the page's w-80 popovers: these rows carry a thumbnail,
          a name and issue badges side by side. */}
      <PopoverContent className="w-96" align="start">
        <PopoverHeader>
          <PopoverTitle>
            {items.length === 0
              ? "No issues"
              : `${items.length} product${items.length === 1 ? "" : "s"} with issues`}
          </PopoverTitle>
          <PopoverDescription>
            {items.length === 0
              ? "Every product has the cost, price and stock it needs."
              : "Click a product to edit it."}
          </PopoverDescription>
        </PopoverHeader>

        {items.length > 0 && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant={filter === "all" ? "secondary" : "outline"}
                size="sm"
                onClick={() => setFilter("all")}
              >
                All
                <span className="tabular-nums opacity-70">{items.length}</span>
              </Button>
              {present.map((check) => (
                <Button
                  key={check.key}
                  variant={filter === check.key ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setFilter(check.key)}
                >
                  {check.label}
                  <span className="tabular-nums opacity-70">{counts.get(check.key)}</span>
                </Button>
              ))}
            </div>

            <ul className="-mx-1 max-h-80 overflow-y-auto">
              {shown.length === 0 && (
                <li>
                  <Empty>
                    <EmptyHeader>
                      <EmptyTitle>No products with this issue.</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                </li>
              )}
              {shown.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/admin/products/${item.id}/edit`}
                    target="_blank"
                    rel="noopener"
                    onClick={() => setOpen(false)}
                    className="hover:bg-muted/50 flex items-center gap-3 rounded-md px-1 py-2"
                  >
                    {item.image ? (
                      <ProductImage
                        src={item.image}
                        alt=""
                        width={36}
                        height={36}
                        className="size-9 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <span className="bg-muted size-9 shrink-0 rounded-md" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      {item.issues.some((i) => i.detail) && (
                        <span className="text-muted-foreground block truncate text-xs">
                          {item.issues
                            .map((i) => i.detail)
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-1">
                      {item.issues.map((issue) => (
                        <Badge
                          key={issue.key}
                          variant="outline"
                          className="border-destructive/40 text-destructive text-[11px]"
                        >
                          {issue.label}
                        </Badge>
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
