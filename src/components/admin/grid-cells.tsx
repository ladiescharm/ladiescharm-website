"use client";

import * as React from "react";
import { ChevronRight, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { DataGridCellWrapper } from "@/components/data-grid/data-grid-cell-wrapper";
import {
  NumberCell,
  ShortTextCell,
} from "@/components/data-grid/data-grid-cell-variants";
import type { DataGridCellProps } from "@/types/data-grid";

/**
 * Admin-specific cell variants for the diceui Data Grid.
 *
 * All of them are read-only at the grid level (interactive children stop
 * propagation so the grid never enters cell-edit mode on top of them), except
 * TreeNameCell which reuses the ShortTextCell contentEditable contract.
 */

// ── Context: row actions + tree expand callbacks ────────────────────────────

export interface GridRowContextValue {
  renderActions?: (row: Record<string, unknown>) => React.ReactNode;
  onToggleExpand?: (id: number) => void;
  isExpanded?: (id: number) => boolean;
  onPreviewImage?: (url: string) => void;
}

const GridRowContext = React.createContext<GridRowContextValue>({});

export function GridRowProvider({
  value,
  children,
}: {
  value: GridRowContextValue;
  children: React.ReactNode;
}) {
  return <GridRowContext.Provider value={value}>{children}</GridRowContext.Provider>;
}

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

/** Wrapper configured to never enter grid edit mode (interactive cells). */
function StaticWrapper<TData>({
  children,
  ...props
}: DataGridCellProps<TData> & { children: React.ReactNode }) {
  return (
    <DataGridCellWrapper {...props} readOnly>
      {children}
    </DataGridCellWrapper>
  );
}

// ── Product image preview cell ──────────────────────────────────────────────

const IMAGE_SIZES: Record<string, string> = {
  short: "h-6 w-6",
  medium: "h-11 w-11",
  tall: "h-16 w-16",
  "extra-tall": "h-21 w-21",
};

export function ImageCell<TData>(props: DataGridCellProps<TData>) {
  const { onPreviewImage } = React.useContext(GridRowContext);
  const row = props.cell.row.original as { image?: string | null; name?: string };
  const boxSize = IMAGE_SIZES[props.rowHeight] ?? IMAGE_SIZES.medium;
  return (
    <StaticWrapper {...props}>
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          stop(e);
          if (row.image) onPreviewImage?.(row.image);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && row.image) {
            stop(e);
            onPreviewImage?.(row.image);
          }
        }}
        title={row.image ? "Click to preview" : undefined}
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20 ${boxSize} ${row.image ? "cursor-zoom-in hover:border-primary/50 transition-colors" : ""}`}
      >
        {row.image ? (
          // Plain img: Next's optimizer re-downloads remote (Daraz CDN)
          // thumbnails server-side and times out on slow responses.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.image} alt={row.name ?? ""} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <Package className="h-3.5 w-3.5 text-muted-foreground/50" />
        )}
      </div>
    </StaticWrapper>
  );
}

// ── Row selector + ID combined cell ─────────────────────────────────────────

export function SelectIdCell<TData>(props: DataGridCellProps<TData>) {
  const { tableMeta } = props;
  const row = props.cell.row;
  const checked = row.getIsSelected();

  return (
    <StaticWrapper {...props}>
      <label className="flex items-center gap-2 cursor-pointer select-none">
        <Checkbox
          checked={checked}
          onClick={(e) => {
            if (e.shiftKey) {
              e.preventDefault();
              tableMeta?.onRowSelect?.(row.id, !checked, true);
            }
          }}
          onCheckedChange={(value) => {
            if (tableMeta?.onRowSelect) {
              tableMeta.onRowSelect(row.id, value === true, false);
            } else {
              row.toggleSelected(value === true);
            }
          }}
          aria-label="Select row"
          className="relative transition-[shadow,border] hover:border-primary/40"
        />
        <span className="text-xs tabular-nums text-muted-foreground">
          {Number(props.cell.getValue()).toLocaleString()}
        </span>
      </label>
    </StaticWrapper>
  );
}

// ── Status badge cell: reads statusLabel / statusTone off the row ───────────

const TONE_CLASSES: Record<string, string> = {
  green: "border-success/40 text-success",
  red: "border-destructive/40 text-destructive",
  amber: "border-warning-border text-warning",
  blue: "border-info-border text-info",
  purple: "border-violet-border text-violet",
  gray: "border-muted-foreground/40 text-muted-foreground",
};

export function StatusBadgeCell<TData>(props: DataGridCellProps<TData>) {
  const row = props.cell.row.original as Record<string, unknown>;
  // Label comes from the cell value; tone from `<columnId>__tone` on the row
  const label = String(props.cell.getValue() ?? "—");
  const tone = TONE_CLASSES[String(row[`${props.columnId}__tone`] ?? "gray")] ?? TONE_CLASSES.gray;
  return (
    <StaticWrapper {...props}>
      <Badge variant="outline" className={`text-[11px] ${tone}`}>
        {label}
      </Badge>
    </StaticWrapper>
  );
}

// ── Read-only display cells (the grid ignores enableEditing) ────────────────

export function ReadOnlyTextCell<TData>(props: DataGridCellProps<TData>) {
  const value = props.cell.getValue();
  return (
    <StaticWrapper {...props}>
      <span className="text-[13px] text-muted-foreground truncate block">
        {value == null || value === "" ? "—" : String(value)}
      </span>
    </StaticWrapper>
  );
}

export function ReadOnlyNumberCell<TData>(props: DataGridCellProps<TData>) {
  const value = props.cell.getValue() as number | null;
  return (
    <StaticWrapper {...props}>
      <span className="text-[13px] text-muted-foreground tabular-nums">
        {value == null ? "—" : value.toLocaleString()}
      </span>
    </StaticWrapper>
  );
}

// ── Variant-aware cells: product-level price/SKU/stock are set per-variant ──────
// When the row has variants (variantCount > 0) the grid shows read-only values
// (via the same static cells the ro-* variants use); otherwise it falls through
// to the normal editable cells.

function isVariantRow<TData>(props: DataGridCellProps<TData>): boolean {
  const row = props.cell.row.original as { variantCount?: number };
  return (row.variantCount ?? 0) > 0;
}

export function VariantAwareNumberCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) return <ReadOnlyNumberCell {...props} />;
  return <NumberCell {...props} />;
}

export function VariantAwareTextCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) return <ReadOnlyTextCell {...props} />;
  return <ShortTextCell {...props} />;
}

export function VariantAwarePriceCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) {
    const { priceRange } = props.cell.row.original as { priceRange?: string | null };
    return (
      <StaticWrapper {...props}>
        <span className="text-[13px] text-muted-foreground truncate block">
          {priceRange ?? "—"}
        </span>
      </StaticWrapper>
    );
  }
  return <NumberCell {...props} />;
}

// ── Row actions cell: renders buttons from context ──────────────────────────

export function RowActionsCell<TData>(props: DataGridCellProps<TData>) {
  const { renderActions } = React.useContext(GridRowContext);
  const row = props.cell.row.original as Record<string, unknown>;
  return (
    <StaticWrapper {...props}>
      <div className="flex items-center justify-end gap-1" onClick={stop}>
        {renderActions ? renderActions(row) : null}
      </div>
    </StaticWrapper>
  );
}

// ── Category tree-name cell: indent + expand chevron + inline rename ────────

export function TreeNameCell<TData>({
  cell,
  tableMeta,
  rowIndex,
  columnId,
  isFocused,
  isEditing,
  isSelected,
  isSearchMatch,
  isActiveSearchMatch,
  readOnly,
  rowHeight,
}: DataGridCellProps<TData>) {
  const { onToggleExpand, isExpanded } = React.useContext(GridRowContext);
  const row = cell.row.original as {
    id: number;
    name: string;
    depth: number;
    has_children: boolean;
    slug: string;
  };
  const initialValue = cell.getValue() as string;
  const [value, setValue] = React.useState(initialValue);
  const cellRef = React.useRef<HTMLDivElement>(null);

  // Keep local display in sync with external data updates (e.g. revert)
  if (initialValue !== value && !isEditing) setValue(initialValue);

  const commit = () => {
    const current = cellRef.current?.textContent ?? "";
    if (!readOnly && current !== initialValue) {
      tableMeta?.onDataUpdate?.({ rowIndex, columnId, value: current });
    }
    tableMeta?.onCellEditingStop?.();
  };

  return (
    <DataGridCellWrapper
      cell={cell}
      tableMeta={tableMeta}
      rowIndex={rowIndex}
      columnId={columnId}
      isFocused={isFocused}
      isEditing={isEditing}
      isSelected={isSelected}
      isSearchMatch={isSearchMatch}
      isActiveSearchMatch={isActiveSearchMatch}
      readOnly={readOnly}
      rowHeight={rowHeight}
      onKeyDown={(e) => {
        if (!isEditing || e.key === "Enter") return;
        e.stopPropagation();
      }}
    >
      <div
        className="flex items-center gap-1 min-w-0"
        style={{ paddingLeft: `${row.depth * 20}px` }}
      >
        {row.has_children ? (
          <button
            type="button"
            onClick={(e) => {
              stop(e);
              onToggleExpand?.(row.id);
            }}
            className="p-0.5 rounded hover:bg-muted shrink-0"
            aria-label="Toggle subcategories"
          >
            <ChevronRight
              className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${
                isExpanded?.(row.id) ? "rotate-90" : ""
              }`}
            />
          </button>
        ) : (
          <span className="w-[18px] shrink-0 flex justify-center">
            <span className="w-1 h-1 rounded-full bg-muted-foreground/30" />
          </span>
        )}
        <div
          ref={cellRef}
          contentEditable={isEditing}
          suppressContentEditableWarning
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") {
              setValue(initialValue);
              cellRef.current?.blur();
            }
          }}
          className="flex-1 min-w-0 outline-none text-[13px] font-medium line-clamp-1"
          title={row.name}
        >
          {!isEditing ? row.name : null}
        </div>
      </div>
    </DataGridCellWrapper>
  );
}
