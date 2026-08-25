"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DataGrid } from "@/components/data-grid/data-grid";
import { DataGridFilterMenu } from "@/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu } from "@/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu } from "@/components/data-grid/data-grid-view-menu";
import { useDataGrid } from "@/hooks/use-data-grid";
import { getFilterFn } from "@/lib/data-grid-filters";
import { useElementHeight } from "@/hooks/use-element-height";
import type { ColumnDef } from "@tanstack/react-table";
import { GridRowProvider, type GridRowContextValue } from "@/components/admin/grid-cells";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { DarazIcon } from "@/components/svg/DarazIcon";
import { ProductRowActions } from "./ProductRowActions";
import { updateProductCells, type ProductCellPatch } from "./actions";

export interface CategoryOption {
  id: number;
  name: string;
}

/** Flat row shape the grid edits — mirrors products table columns. */
export interface ProductRow {
  id: number;
  name: string;
  slug: string;
  image: string | null;
  sku: string | null;
  daraz_id: number | null;
  categoryId: string; // "" = uncategorized (select cells use string values)
  variantCount: number;
  stock: number;
  price: number | null;
  description: string;
  highlights: string;
  tagsString: string;
  is_featured: boolean;
  is_new: boolean;
  status_label: string;
  status_tone: string;
}



export function ProductsGridClient({
  initialRows,
  categories,
  toolbarActions,
}: {
  initialRows: ProductRow[];
  categories: CategoryOption[];
  toolbarActions?: React.ReactNode;
}) {
  const router = useRouter();

  const [accepted, setAccepted] = React.useState(initialRows);
  const [data, setData] = React.useState(initialRows);

  // Server refreshes (router.refresh) flow new rows in — accept them once.
  if (accepted !== initialRows) {
    setAccepted(initialRows);
    setData(initialRows);
  }

  const persistDiffs = React.useCallback(
    async (prev: ProductRow[], next: ProductRow[]) => {
      const prevById = new Map(prev.map((r) => [r.id, r]));
      const jobs: Promise<void>[] = [];

      for (const row of next) {
        const before = prevById.get(row.id);
        if (!before) continue;

        const patch: ProductCellPatch = {};
        if (row.name !== before.name) patch.name = row.name;
        if (row.sku !== before.sku) patch.sku = row.sku ?? "";
        if (row.categoryId !== before.categoryId) patch.category_id = row.categoryId || null;
        if (row.stock !== before.stock) patch.stock = row.stock;
        if (row.price !== before.price) patch.price = row.price ?? undefined;
        if (row.description !== before.description) patch.product_description = row.description;
        if (row.highlights !== before.highlights) patch.highlights = row.highlights;
        if (row.tagsString !== before.tagsString) patch.tags = row.tagsString;
        if (row.is_featured !== before.is_featured) patch.is_featured = row.is_featured;
        if (row.is_new !== before.is_new) patch.is_new = row.is_new;

        if (Object.keys(patch).length === 0) continue;
        const label = before.name;
        jobs.push(
          updateProductCells(row.id, patch).then((res) => {
            if (res?.error) toast.error(`${label}: ${res.error}`);
          }),
        );
      }

      if (jobs.length === 0) return;
      await Promise.all(jobs);
      router.refresh();
    },
    [router],
  );

  const handleDataChange = React.useCallback(
    (next: ProductRow[]) => {
      setData(next);
      void persistDiffs(data, next);
    },
    [data, persistDiffs],
  );

  const columns = React.useMemo<ColumnDef<ProductRow>[]>(() => {
    const filterFn = getFilterFn<ProductRow>();
    return [
      {
        id: "image",
        header: "",
        meta: { label: "Image", cell: { variant: "ro-image" } },
        enableSorting: false,
        size: 56,
      },
      {
        accessorKey: "name",
        header: "Name",
        meta: { label: "Name", cell: { variant: "short-text" } },
        filterFn,
        size: 220,
      },
      {
        accessorKey: "sku",
        header: "SKU",
        meta: { label: "SKU", cell: { variant: "short-text" } },
        filterFn,
        size: 150,
      },
      {
        accessorKey: "categoryId",
        header: "Category",
        meta: {
          label: "Category",
          cell: {
            variant: "select",
            options: [
              { value: "", label: "No category" },
              ...categories.map((c) => ({ value: String(c.id), label: c.name })),
            ],
          },
        },
        filterFn,
        size: 160,
      },
      {
        accessorKey: "stock",
        header: "Stock",
        meta: { label: "Stock", cell: { variant: "number", min: 0, step: 1 } },
        filterFn,
        size: 100,
      },
      {
        accessorKey: "price",
        header: "Price",
        meta: { label: "Price", cell: { variant: "number", min: 0, step: 0.01 } },
        filterFn,
        size: 110,
      },
      {
        accessorKey: "description",
        header: "Description",
        meta: { label: "Description", cell: { variant: "long-text" } },
        filterFn,
        size: 240,
      },
      {
        accessorKey: "highlights",
        header: "Highlights",
        meta: { label: "Highlights", cell: { variant: "long-text" } },
        filterFn,
        size: 200,
      },
      {
        accessorKey: "tagsString",
        header: "Tags",
        meta: { label: "Tags", cell: { variant: "short-text" } },
        filterFn,
        size: 180,
      },
      {
        accessorKey: "is_featured",
        header: "Featured",
        meta: { label: "Featured", cell: { variant: "checkbox" } },
        filterFn,
        size: 95,
      },
      {
        accessorKey: "is_new",
        header: "New",
        meta: { label: "New", cell: { variant: "checkbox" } },
        filterFn,
        size: 80,
      },
      {
        accessorKey: "variantCount",
        header: "Variants",
        meta: { label: "Variants", cell: { variant: "ro-number" } },
        filterFn,
        enableEditing: false,
        size: 90,
      },
      {
        accessorKey: "status_label",
        header: "Status",
        meta: { label: "Status", cell: { variant: "badge" } },
        filterFn,
        enableEditing: false,
        size: 120,
      },
      {
        id: "actions",
        header: "",
        meta: { cell: { variant: "row-actions" }, label: "Actions" },
        enableSorting: false,
        enableHiding: false,
        size: 110,
      },
    ];
  }, [categories]);

  const gridContext = React.useMemo<GridRowContextValue>(
    () => ({
      renderActions: (row) => (
        <>
          <Link
            href={`/product/${row.slug}`}
            target="_blank"
            title="Open product page"
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-primary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          {(row.daraz_id as number | null) != null && (
            <Link
              href={`https://www.daraz.pk/products/-i${row.daraz_id}.html`}
              target="_blank"
              title="Open in Daraz"
              className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-[#f36f21]"
            >
              <DarazIcon className="h-3.5 w-3.5" />
            </Link>
          )}
          <ProductRowActions productId={row.id as number} productName={row.name as string} />
        </>
      ),
    }),
    [],
  );

  const { table, ...dataGridProps } = useDataGrid<ProductRow>({
    data,
    columns,
    onDataChange: handleDataChange,
    getRowId: (row) => String(row.id),
    rowHeight: "tall",
    enableSearch: true,
    initialState: {
      sorting: [{ id: "product", desc: false }],
      columnPinning: { left: ["image"], right: ["actions"] },
    },
  });

  const [fillRef, fillHeight] = useElementHeight<HTMLDivElement>();

  return (
    <GridRowProvider value={gridContext}>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div role="toolbar" className="flex items-center gap-2 shrink-0 px-4 pt-4 pb-2 md:px-6">
          {toolbarActions && (
            <div className="flex items-center gap-2 flex-wrap">{toolbarActions}</div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <DataGridFilterMenu table={table} />
            <DataGridSortMenu table={table} />
            <DataGridViewMenu table={table} />
          </div>
        </div>
        <div ref={fillRef} className="min-h-0 flex-1">
          <DataGrid table={table} {...dataGridProps} height={fillHeight} stretchColumns />
        </div>
      </div>
    </GridRowProvider>
  );
}
