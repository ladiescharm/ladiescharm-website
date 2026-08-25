"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DataGrid } from "@/components/data-grid/data-grid";
import { DataGridFilterMenu } from "@/components/data-grid/data-grid-filter-menu";
import { DataGridRowHeightMenu } from "@/components/data-grid/data-grid-row-height-menu";
import { DataGridSortMenu } from "@/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu } from "@/components/data-grid/data-grid-view-menu";
import { useDataGrid } from "@/hooks/use-data-grid";
import { getFilterFn } from "@/lib/data-grid-filters";
import { useElementHeight } from "@/hooks/use-element-height";
import type { ColumnDef } from "@tanstack/react-table";
import { GridRowProvider, type GridRowContextValue } from "@/components/admin/grid-cells";
import { DiscountRowActions } from "./DiscountRowActions";
import { updateDiscountCells, type DiscountCellPatch } from "./actions";

export interface DiscountRow {
  id: number;
  code: string;
  discount_type: string;
  discount_value: number | null;
  min_order_value: number | null;
  usage_limit: number | null;
  times_used: number;
  activation_mode: string;
  start_date: string; // yyyy-MM-dd for the date cell
  end_date: string; // "" = no end
  is_active: boolean;
  status_label: string;
  status_tone: string;
}

function deriveStatus(row: DiscountRow): Pick<DiscountRow, "status_label" | "status_tone"> {
  const now = new Date();
  if (!row.is_active) return { status_label: "Inactive", status_tone: "gray" };
  if (row.end_date && new Date(row.end_date) < now) return { status_label: "Expired", status_tone: "red" };
  if (new Date(row.start_date) > now) return { status_label: "Scheduled", status_tone: "blue" };
  if (row.usage_limit != null && row.times_used >= row.usage_limit)
    return { status_label: "Limit reached", status_tone: "amber" };
  return { status_label: "Active", status_tone: "green" };
}


export function DiscountsGridClient({
  initialRows,
  toolbarActions,
}: {
  initialRows: DiscountRow[];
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
    async (prev: DiscountRow[], next: DiscountRow[]) => {
      const prevById = new Map(prev.map((r) => [r.id, r]));
      const jobs: Promise<void>[] = [];

      for (const row of next) {
        const before = prevById.get(row.id);
        if (!before) continue;

        const patch: DiscountCellPatch = {};
        if (row.code !== before.code) patch.code = row.code;
        if (row.discount_type !== before.discount_type) patch.discount_type = row.discount_type;
        if (row.discount_value !== before.discount_value) patch.discount_value = row.discount_value;
        if (row.min_order_value !== before.min_order_value) patch.min_order_value = row.min_order_value;
        if (row.usage_limit !== before.usage_limit) patch.usage_limit = row.usage_limit;
        if (row.start_date !== before.start_date) patch.start_date = row.start_date;
        if (row.end_date !== before.end_date) patch.end_date = row.end_date || null;
        if (row.is_active !== before.is_active) patch.is_active = row.is_active;

        if (Object.keys(patch).length === 0) continue;
        const label = before.code;
        jobs.push(
          updateDiscountCells(row.id, patch).then((res) => {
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
    (next: DiscountRow[]) => {
      // Refresh derived status live so the badge tracks edits immediately
      const refreshed = next.map((r) => ({ ...r, ...deriveStatus(r) }));
      setData(refreshed);
      void persistDiffs(data, next);
    },
    [data, persistDiffs],
  );

  const columns = React.useMemo<ColumnDef<DiscountRow>[]>(() => {
    const filterFn = getFilterFn<DiscountRow>();
    return [
      {
        accessorKey: "code",
        header: "Code",
        meta: { label: "Code", cell: { variant: "short-text" } },
        filterFn,
        size: 150,
      },
      {
        accessorKey: "discount_type",
        header: "Type",
        meta: {
          label: "Type",
          cell: {
            variant: "select",
            options: [
              { value: "percentage", label: "Percentage" },
              { value: "fixed_amount", label: "Fixed amount" },
              { value: "free_shipping", label: "Free shipping" },
            ],
          },
        },
        filterFn,
        size: 140,
      },
      {
        accessorKey: "discount_value",
        header: "Value",
        meta: { label: "Value", cell: { variant: "number", min: 0, step: 0.01 } },
        filterFn,
        size: 100,
      },
      {
        accessorKey: "min_order_value",
        header: "Min. Order",
        meta: { label: "Min. order", cell: { variant: "number", min: 0, step: 1 } },
        filterFn,
        size: 110,
      },
      {
        accessorKey: "usage_limit",
        header: "Limit",
        meta: { label: "Usage limit", cell: { variant: "number", min: 0, step: 1 } },
        filterFn,
        size: 90,
      },
      {
        accessorKey: "start_date",
        header: "Starts",
        meta: { label: "Start date", cell: { variant: "date" } },
        filterFn,
        size: 130,
      },
      {
        accessorKey: "end_date",
        header: "Ends",
        meta: { label: "End date", cell: { variant: "date" } },
        filterFn,
        size: 130,
      },
      {
        accessorKey: "is_active",
        header: "Active",
        meta: { label: "Active", cell: { variant: "checkbox" } },
        filterFn,
        size: 85,
      },
      {
        accessorKey: "times_used",
        header: "Used",
        meta: { label: "Used", cell: { variant: "ro-number" } },
        filterFn,
        enableEditing: false,
        size: 80,
      },
      {
        id: "mode_label",
        accessorFn: (row) => (row.activation_mode === "event_based" ? "Event" : "Fixed"),
        header: "Mode",
        meta: { label: "Mode", cell: { variant: "badge" } },
        filterFn,
        enableEditing: false,
        size: 95,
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
        size: 100,
      },
    ];
  }, []);

  const gridContext = React.useMemo<GridRowContextValue>(
    () => ({
      renderActions: (row) => (
        <DiscountRowActions discountId={row.id as number} discountCode={row.code as string} />
      ),
    }),
    [],
  );

  const { table, ...dataGridProps } = useDataGrid<DiscountRow>({
    data,
    columns,
    onDataChange: handleDataChange,
    getRowId: (row) => String(row.id),
    rowHeight: "medium",
    enableSearch: true,
    initialState: {
      sorting: [{ id: "code", desc: false }],
      columnPinning: { left: ["code"], right: ["actions"] },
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
