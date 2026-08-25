"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { DataGrid } from "@/components/data-grid/data-grid";
import { DataGridFilterMenu } from "@/components/data-grid/data-grid-filter-menu";
import { DataGridRowHeightMenu } from "@/components/data-grid/data-grid-row-height-menu";
import { DataGridSortMenu } from "@/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu } from "@/components/data-grid/data-grid-view-menu";
import { useDataGrid } from "@/hooks/use-data-grid";
import { getFilterFn } from "@/lib/data-grid-filters";
import type { ColumnDef } from "@tanstack/react-table";
import { GridRowProvider, type GridRowContextValue } from "@/components/admin/grid-cells";
import { CategoryRowActions } from "./CategoryRowActions";
import { updateCategoryCells } from "./actions";
import { useElementHeight } from "@/hooks/use-element-height";

export interface CategoryGridRow {
  id: number;
  name: string;
  slug: string;
  depth: number;
  has_children: boolean;
  parentName: string;
  product_count: number;
  sort_order: number;
  hidden: boolean;
  description: string;
}

interface DetailedCategory {
  id: number;
  name: string;
  slug: string | null;
  description: string | null;
  sort_order: number;
  hidden: boolean;
  parent_id: number | null;
  product_count: number;
  parent?: { id: number; name: string } | null;
}

/** Flatten the hierarchy in display order; expansion filters the rows. */
function buildRows(cats: DetailedCategory[], expanded: Set<number>): CategoryGridRow[] {
  const byParent = new Map<number, DetailedCategory[]>();
  for (const c of cats) {
    const key = c.parent_id ?? -1;
    const list = byParent.get(key) ?? [];
    list.push(c);
    byParent.set(key, list);
  }

  const rows: CategoryGridRow[] = [];
  const visit = (list: DetailedCategory[], depth: number) => {
    for (const c of list) {
      const children = byParent.get(c.id) ?? [];
      rows.push({
        id: c.id,
        name: c.name,
        slug: c.slug ?? "",
        depth,
        has_children: children.length > 0,
        parentName: c.parent?.name ?? "",
        product_count: c.product_count,
        sort_order: c.sort_order,
        hidden: c.hidden,
        description: c.description ?? "",
      });
      if (children.length > 0 && expanded.has(c.id)) visit(children, depth + 1);
    }
  };
  visit(byParent.get(-1) ?? [], 0);
  return rows;
}

export function CategoriesGridClient({
  categories,
  toolbarActions,
}: {
  categories: DetailedCategory[];
  toolbarActions?: React.ReactNode;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = React.useState<Set<number>>(() => {
    // Expand roots that have children
    const initial = new Set<number>();
    for (const c of categories) {
      if (c.parent_id == null && categories.some((x) => x.parent_id === c.id)) initial.add(c.id);
    }
    return initial;
  });

  const nextRows = React.useMemo(() => buildRows(categories, expanded), [categories, expanded]);
  const [accepted, setAccepted] = React.useState<CategoryGridRow[]>(nextRows);
  const [data, setData] = React.useState<CategoryGridRow[]>(nextRows);

  // Expansion or server refresh produces new rows — accept them once per change
  if (accepted !== nextRows) {
    setAccepted(nextRows);
    setData(nextRows);
  }

  const toggleExpand = React.useCallback((id: number) => {
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  const persistDiffs = React.useCallback(
    async (prev: CategoryGridRow[], next: CategoryGridRow[]) => {
      const prevById = new Map(prev.map((r) => [r.id, r]));
      const jobs: Promise<void>[] = [];

      for (const row of next) {
        const before = prevById.get(row.id);
        if (!before) continue;

        const patch: { name?: string; sort_order?: number; hidden?: boolean } = {};
        if (row.name !== before.name) patch.name = row.name;
        if (row.sort_order !== before.sort_order) patch.sort_order = row.sort_order;
        if (row.hidden !== before.hidden) patch.hidden = row.hidden;

        if (Object.keys(patch).length === 0) continue;
        const label = before.name;
        jobs.push(
          updateCategoryCells(row.id, patch).then((res) => {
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
    (next: CategoryGridRow[]) => {
      setData(next);
      void persistDiffs(data, next);
    },
    [data, persistDiffs],
  );

  const columns = React.useMemo<ColumnDef<CategoryGridRow>[]>(() => {
    const filterFn = getFilterFn<CategoryGridRow>();
    return [
      {
        accessorKey: "name",
        header: "Category",
        meta: { label: "Category", cell: { variant: "tree-name" } },
        filterFn,
        size: 300,
      },
      {
        accessorKey: "sort_order",
        header: "Sort",
        meta: { label: "Sort order", cell: { variant: "number", min: 0, step: 1 } },
        filterFn,
        size: 90,
      },
      {
        accessorKey: "hidden",
        header: "Hidden",
        meta: { label: "Hidden", cell: { variant: "checkbox" } },
        filterFn,
        size: 90,
      },
      {
        accessorKey: "description",
        header: "Description",
        meta: { label: "Description", cell: { variant: "long-text" } },
        filterFn,
        size: 260,
      },
      {
        accessorKey: "slug",
        header: "Slug",
        meta: { label: "Slug", cell: { variant: "ro-text" } },
        filterFn,
        enableEditing: false,
        size: 200,
      },
      {
        accessorKey: "parentName",
        header: "Parent",
        meta: { label: "Parent", cell: { variant: "ro-text" } },
        filterFn,
        enableEditing: false,
        size: 150,
      },
      {
        accessorKey: "product_count",
        header: "Products",
        meta: { label: "Products", cell: { variant: "ro-number" } },
        filterFn,
        enableEditing: false,
        size: 100,
      },
      {
        id: "actions",
        header: "",
        meta: { cell: { variant: "row-actions" }, label: "Actions" },
        enableSorting: false,
        enableHiding: false,
        size: 100,
      },
    ];
  }, []);

  const gridContext = React.useMemo<GridRowContextValue>(
    () => ({
      renderActions: (row) => (
        <>
          <Link
            href={`/category/${row.slug}`}
            target="_blank"
            title="View storefront page"
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-primary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <CategoryRowActions
            categoryId={row.id as number}
            categoryName={row.name as string}
            productCount={row.product_count as number}
          />
        </>
      ),
      onToggleExpand: toggleExpand,
      isExpanded: (id) => expanded.has(id),
    }),
    [toggleExpand, expanded],
  );

  const { table, ...dataGridProps } = useDataGrid<CategoryGridRow>({
    data,
    columns,
    onDataChange: handleDataChange,
    getRowId: (row) => String(row.id),
    rowHeight: "medium",
    enableSearch: true,
    initialState: {
      columnPinning: { left: ["name"], right: ["actions"] },
    },
  });

  const [fillRef, fillHeight] = useElementHeight<HTMLDivElement>();

  return (
    <GridRowProvider value={gridContext}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div role="toolbar" className="flex items-center gap-2 shrink-0 p-4 md:px-6">
          {toolbarActions && (
            <div className="flex items-center gap-2 flex-wrap">{toolbarActions}</div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <DataGridFilterMenu table={table} />
            <DataGridSortMenu table={table} />
            <DataGridRowHeightMenu table={table} />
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
