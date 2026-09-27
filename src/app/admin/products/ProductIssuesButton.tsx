"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ProductIssue } from "@/lib/product-issues";

export interface ProductIssueItem {
  id: number;
  name: string;
  image: string | null;
  issues: ProductIssue[];
}

/**
 * Toolbar entry point for the catalog issues report. The checks themselves live
 * in lib/product-issues.ts — this only presents them. Items are computed on the
 * server (page.tsx) so the payload is just the flagged rows, not the catalog.
 */
export function ProductIssuesButton({ items }: { items: ProductIssueItem[] }) {
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <AlertTriangle className="size-3.5" />
          Issues
          {items.length > 0 && (
            <Badge variant="destructive" className="tabular-nums">
              {items.length}
            </Badge>
          )}
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {items.length === 0
              ? "No issues"
              : `${items.length} product${items.length === 1 ? "" : "s"} with issues`}
          </DialogTitle>
          <DialogDescription>
            {items.length === 0
              ? "Every product has the cost, price and catalog details it needs."
              : "Fix these before the product can sell properly. Click one to edit it."}
          </DialogDescription>
        </DialogHeader>

        {items.length > 0 && (
          <ul className="-mx-1 max-h-[60vh] overflow-y-auto">
            {items.map((item) => (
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
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {item.name}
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
        )}
      </DialogContent>
    </Dialog>
  );
}
