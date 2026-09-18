"use client";

import * as React from "react";
import { ChevronRight, Loader2, Package } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataGridCellWrapper } from "@/components/data-grid/data-grid-cell-wrapper";
import {
  NumberCell,
  ShortTextCell,
} from "@/components/data-grid/data-grid-cell-variants";
import type { DataGridCellProps } from "@/types/data-grid";
import type { VariantCellUpdate } from "@/app/admin/products/actions";

/**
 * Admin-specific cell variants for the diceui Data Grid.
 *
 * Most are read-only at the grid level (interactive children stop
 * propagation so the grid never enters cell-edit mode on top of them); the
 * editable ones are TreeNameCell (reuses the ShortTextCell contentEditable
 * contract) and the per-variant price/stock/cost popup (VariantEditCell).
 */

// ── Context: row actions + tree expand callbacks ────────────────────────────

export interface GridRowContextValue {
  renderActions?: (row: Record<string, unknown>) => React.ReactNode;
  onToggleExpand?: (id: number) => void;
  isExpanded?: (id: number) => boolean;
  onPreviewImage?: (url: string) => void;
  /** Persists label-wise per-variant edits from the variant popup. */
  onSaveVariants?: (
    productId: number,
    updates: VariantCellUpdate[]
  ) => Promise<{ error?: string; success?: boolean }>;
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

// ── Variant-aware cells: product-level price/stock/cost/SKU are set per-variant ──
// When the row has variants (variantCount > 0) those cells open a per-variant
// editing popup (VariantEditCell); otherwise they fall through to the normal
// editable cells.

function isVariantRow<TData>(props: DataGridCellProps<TData>): boolean {
  const row = props.cell.row.original as { variantCount?: number };
  return (row.variantCount ?? 0) > 0;
}

type VariantEditField = "price" | "stock" | "cost" | "sku";

function isVariantEditField(columnId: string): columnId is VariantEditField {
  return (
    columnId === "price" ||
    columnId === "stock" ||
    columnId === "cost" ||
    columnId === "sku"
  );
}

const VARIANT_FIELD_LABEL: Record<VariantEditField, string> = {
  price: "Price",
  stock: "Stock",
  cost: "Cost",
  sku: "SKU",
};

interface VariantSummary {
  id: number;
  label: string;
  price: number;
  stock: number;
  cost: number | null;
  sku?: string | null;
}

/** One label-wise input per variant for the price/stock/cost column edited. */
function VariantEditCell<TData>({ ...props }: DataGridCellProps<TData>) {
  const { cell, columnId, tableMeta, isEditing } = props;
  const { onSaveVariants } = React.useContext(GridRowContext);
  const row = cell.row.original as {
    id: number;
    name: string;
    priceRange?: string | null;
    costRange?: string | null;
    stock?: number;
    sku?: string | null;
    variants?: VariantSummary[];
  };
  const variants = row.variants ?? [];
  const field = isVariantEditField(columnId) ? columnId : "price";

  const displayValue =
    field === "price"
      ? (row.priceRange ?? "—")
      : field === "cost"
        ? (row.costRange ?? "—")
        : field === "sku"
          ? (row.sku ?? "—")
          : row.stock != null
            ? row.stock.toLocaleString()
            : "—";

  const close = React.useCallback(() => tableMeta?.onCellEditingStop?.(), [tableMeta]);

  return (
    <>
      <DataGridCellWrapper {...props}>
        <span className="text-[13px] text-muted-foreground truncate block">
          {displayValue}
        </span>
      </DataGridCellWrapper>
      {isEditing && (
        <VariantEditor
          field={field}
          variants={variants}
          name={row.name}
          productId={row.id}
          onSaveVariants={onSaveVariants}
          onClose={close}
        />
      )}
    </>
  );
}

function VariantEditor({
  field,
  variants,
  name,
  productId,
  onSaveVariants,
  onClose,
}: {
  field: VariantEditField;
  variants: VariantSummary[];
  name: string;
  productId: number;
  onSaveVariants?: GridRowContextValue["onSaveVariants"];
  onClose: () => void;
}) {
  // Mounted fresh per popup, so the initializer carries the row's current values.
  const [values, setValues] = React.useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const v of variants) {
      init[String(v.id)] = field === "sku" ? (v.sku ?? "") : v[field] == null ? "" : String(v[field]);
    }
    return init;
  });
  const [saving, setSaving] = React.useState(false);
  const [bulkValue, setBulkValue] = React.useState("");
  const isStock = field === "stock";
  const isNumber = field !== "sku";

  const computeUpdate = (v: VariantSummary, raw: string): VariantCellUpdate | null | undefined => {
    const upd: VariantCellUpdate = { id: v.id };
    if (field === "sku") {
      const next = raw.trim() || null;
      if (next === (v.sku ?? null)) return null;
      upd.sku = next;
      return upd;
    }
    const current = v[field] as number | null;
    if (raw === "") {
      if (current == null) return null;
      if (isStock) upd.stock = 0;
      else if (field === "price") upd.price = null;
      else upd.cost = null;
      return upd;
    }
    const next = Number(raw);
    if (!Number.isFinite(next) || next < 0) {
      toast.error(`"${v.label || `Variant #${v.id}`}" has an invalid ${field}.`);
      return undefined;
    }
    if (next === current) return null;
    if (isStock) upd.stock = next;
    else if (field === "price") upd.price = next;
    else upd.cost = next;
    return upd;
  };

  const save = async () => {
    const updates: VariantCellUpdate[] = [];
    for (const v of variants) {
      const upd = computeUpdate(v, (values[String(v.id)] ?? "").trim());
      if (upd === undefined) return; // invalid number → keep popup open
      if (upd) updates.push(upd);
    }
    if (!onSaveVariants) {
      onClose();
      return;
    }
    if (updates.length === 0) {
      toast.success("No changes");
      onClose();
      return;
    }
    setSaving(true);
    const res = await onSaveVariants(productId, updates);
    setSaving(false);
    if (res?.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Updated ${updates.length} variant${updates.length === 1 ? "" : "s"}`);
    onClose();
  };

  const applyToAll = () => {
    setValues((s) => {
      const next = { ...s };
      for (const v of variants) next[String(v.id)] = bulkValue;
      return next;
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent data-grid-cell-editor="" className="gap-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">
            {VARIANT_FIELD_LABEL[field]} — {name}
          </DialogTitle>
          <DialogDescription>
            Set the {field === "sku" ? "SKU" : field} per variant. An empty box clears it.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2">
          <input
            type={isNumber ? "number" : "text"}
            min={0}
            step={isStock ? 1 : 0.01}
            value={bulkValue}
            onChange={(e) => setBulkValue(e.target.value)}
            placeholder={`Apply same ${field} to all…`}
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={applyToAll}
            className="shrink-0"
          >
            Apply to all
          </Button>
        </div>
        <div className="grid max-h-[55vh] gap-1.5 overflow-y-auto pr-1">
          {variants.map((v) => (
            <label
              key={v.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">
                  {v.label || `Variant #${v.id}`}
                </span>
                {field !== "sku" && v.sku ? (
                  <span className="block truncate text-[11px] text-muted-foreground tabular-nums">
                    SKU: {v.sku}
                  </span>
                ) : null}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                {field === "price" && (
                  <span className="text-xs text-muted-foreground">Rs</span>
                )}
                <input
                  type={isNumber ? "number" : "text"}
                  min={0}
                  step={isStock ? 1 : 0.01}
                  value={values[String(v.id)] ?? ""}
                  onChange={(e) =>
                    setValues((s) => ({ ...s, [String(v.id)]: e.target.value }))
                  }
                  placeholder={field === "sku" ? "SKU" : undefined}
                  className="h-8 w-28 rounded-md border border-border bg-background px-2 text-sm tabular-nums outline-none focus:border-primary"
                />
              </div>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() => void save()}
            disabled={saving}
            className="gap-1.5"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function VariantAwareNumberCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) return <VariantEditCell {...props} />;
  return <NumberCell {...props} />;
}

export function VariantAwareTextCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) return <VariantEditCell {...props} />;
  return <ShortTextCell {...props} />;
}

export function VariantAwarePriceCell<TData>(props: DataGridCellProps<TData>) {
  if (isVariantRow(props)) return <VariantEditCell {...props} />;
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
