"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DollarSign, Loader2, Sparkles } from "lucide-react";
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
import { getDataGridSelectColumn } from "@/components/data-grid/data-grid-select-column";
import { CellHighlightProvider, useCellHighlights, cellHighlightKey } from "@/components/admin/grid-highlight";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { DarazIcon } from "@/components/svg/DarazIcon";
import { ProductRowActions } from "./ProductRowActions";
import { updateProductCells, bulkUpdatePrices, type ProductCellPatch, type PriceTarget } from "./actions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { charmRound } from "@/lib/utils";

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
  discountedPrice: number | null;
  description: string;
  highlights: string;
  tagsString: string;
  is_featured: boolean;
  is_new: boolean;
  hidden: boolean;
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

  // ── AI / Daraz batch rewrite ──────────────────────────────────────────────
  const [rewriteSource, setRewriteSource] = React.useState<"ai" | "daraz">("ai");
  const [rewriteAction, setRewriteAction] = React.useState("rewrite_descriptions");
  const [batchSize, setBatchSize] = React.useState(10);
  const [rewriting, setRewriting] = React.useState(false);
  const [rewriteMessage, setRewriteMessage] = React.useState("");
  const [highlights, markHighlights, clearHighlights] = useCellHighlights();

  // ── Bulk price update ──────────────────────────────────────────────────────
  const [pricePopoverOpen, setPricePopoverOpen] = React.useState(false);
  const [pricePercentage, setPricePercentage] = React.useState<number>(0);
  const [priceTarget, setPriceTarget] = React.useState<PriceTarget>("both");
  const [charmRounding, setCharmRounding] = React.useState(true);
  const [pricing, setPricing] = React.useState(false);

  // ── Rewrite popover ────────────────────────────────────────────────────────
  const [rewritePopoverOpen, setRewritePopoverOpen] = React.useState(false);

  // Which grid columns each action writes to (for cell highlighting)
  const ACTION_FIELD_BY_ID: Record<string, string> = {
    rewrite_titles: "name",
    recategorize: "categoryId",
    rewrite_descriptions: "description",
    rewrite_highlights: "highlights",
    generate_tags: "tagsString",
    rewrite_skus: "sku",
    // Daraz import fields
    images: "image",
    variants: "variantCount",
  };

  /** Streams one SSE chunk from the migration ai-batch endpoint. */
  function runAiChunk(ids: number[], signal: AbortSignal): Promise<number[]> {
    return new Promise((resolve, reject) => {
      fetch(`/api/admin/products/ai-batch?action=${rewriteAction}&ids=${ids.join(",")}&offset=0`, {
        method: "POST",
        signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const reader = res.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          const updatedIds: number[] = [];
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop()!;
            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              try {
                const e = JSON.parse(line.slice(6));
                if (e.type === "done") {
                  for (const r of e.data?.results ?? []) {
                    if (r.updated) updatedIds.push(Number(r.id));
                  }
                } else if (e.type === "quota_exceeded") {
                  reject(new Error("Gemini quota reached"));
                  return;
                } else if (e.type === "error") {
                  reject(new Error(e.message ?? "AI failed"));
                  return;
                }
              } catch { }
            }
          }
          resolve(updatedIds);
        })
        .catch(reject);
    });
  }

  function handleRewrite() {
    const ids = table.getSelectedRowModel().rows.map((r) => r.original.id);
    void runRewrite(ids);
  }

  async function runRewrite(ids: number[]) {
    if (ids.length === 0 || rewriting) return;
    setRewriting(true);
    setRewriteMessage("");
    const field = ACTION_FIELD_BY_ID[rewriteAction];
    const touched: string[] = [];

    try {
      if (rewriteSource === "daraz") {
        setRewriteMessage(`Importing ${rewriteAction.replace("_", " ")} from Daraz for ${ids.length} product(s)...`);
        const res = await fetch("/api/admin/products/import-daraz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids, field: rewriteAction }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
        // Grid column this action touches, if any (dimensions has no column)
        const field = ACTION_FIELD_BY_ID[rewriteAction];
        const doneKeys = field ? (d.updatedIds ?? []).map((id: number) => cellHighlightKey(id, field)) : [];
        touched.push(...doneKeys);
        // Highlight as soon as this batch lands, not at the very end
        if (doneKeys.length > 0) markHighlights(doneKeys);
        if (d.skipped) toast.warning(`${d.skipped} skipped (no Daraz link or empty value)`);
      } else if (rewriteAction === "rewrite_skus") {
        setRewriteMessage(`Regenerating SKUs from titles for ${ids.length} product(s)...`);
        const { generateSkuFromTitle } = await import("@/lib/sku");
        const byId = new Map(data.map((r) => [r.id, r]));
        for (const id of ids) {
          const row = byId.get(id);
          if (!row) continue;
          const sku = generateSkuFromTitle(row.name);
          const res = await updateProductCells(id, { sku });
          if (res?.error) toast.error(`${row.name}: ${res.error}`);
          else {
            const key = cellHighlightKey(id, "sku");
            touched.push(key);
            markHighlights([key]);
          }
        }
      } else {
        const size = Math.max(1, Math.min(50, batchSize || 10));
        let done = 0;
        for (let i = 0; i < ids.length; i += size) {
          const chunk = ids.slice(i, i + size);
          setRewriteMessage(`AI processing ${done + 1}–${done + chunk.length} of ${ids.length}...`);
          const updatedIds = await runAiChunk(chunk, new AbortController().signal);
          done += chunk.length;
          const chunkKeys = updatedIds.map((id) => cellHighlightKey(id, field));
          touched.push(...chunkKeys);
          // Live highlight the moment a chunk finishes writing
          if (chunkKeys.length > 0) markHighlights(chunkKeys);
        }
      }
      toast.success(
        touched.length > 0
          ? `${touched.length} product(s) rewritten — changed cells are highlighted`
          : "No changes were made"
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rewrite failed");
    } finally {
      setRewriting(false);
      setRewriteMessage("");
    }
  }

  function computePreview() {
    const samples = data.slice(0, 5);
    return samples.map((row) => {
      const results: { name: string; before: string; after: string }[] = [];
      if (priceTarget === "price" || priceTarget === "both") {
        const before = row.price ?? 0;
        const after = charmRounding ? charmRound(before * (1 + pricePercentage / 100)) : Math.round(before * (1 + pricePercentage / 100) * 100) / 100;
        results.push({ name: row.name, before: `Rs ${before}`, after: `Rs ${after}` });
      }
      if (priceTarget === "special_price" || priceTarget === "both") {
        const base = row.discountedPrice ?? row.price ?? 0;
        const after = charmRounding ? charmRound(base * (1 + pricePercentage / 100)) : Math.round(base * (1 + pricePercentage / 100) * 100) / 100;
        results.push({ name: row.name, before: `Rs ${base} (special)`, after: `Rs ${after}` });
      }
      return results;
    }).flat();
  }

  async function handleBulkPriceUpdate() {
    const ids = table.getSelectedRowModel().rows.map((r) => r.original.id);
    if (ids.length === 0 || pricing) return;
    setPricing(true);
    try {
      const res = await bulkUpdatePrices({
        productIds: ids,
        percentage: pricePercentage,
        target: priceTarget,
        charmRounding,
      });
      if (res?.error) {
        toast.error(res.error);
      } else {
        toast.success(`Updated ${res.updatedProducts} product(s) and ${res.updatedVariants} variant(s)`);
        setPricePopoverOpen(false);
        router.refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Price update failed");
    } finally {
      setPricing(false);
    }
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
        if (row.discountedPrice !== before.discountedPrice)
          patch.special_price = row.discountedPrice ?? null;
        if ((row.daraz_id ?? null) !== (before.daraz_id ?? null))
          patch.daraz_id = row.daraz_id ?? null;
        if (row.description !== before.description) patch.product_description = row.description;
        if (row.highlights !== before.highlights) patch.highlights = row.highlights;
        if (row.tagsString !== before.tagsString) patch.tags = row.tagsString;
        if (row.is_featured !== before.is_featured) patch.is_featured = row.is_featured;
        if (row.is_new !== before.is_new) patch.is_new = row.is_new;
        if (row.hidden !== before.hidden) patch.hidden = row.hidden;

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
      getDataGridSelectColumn<ProductRow>({ enableRowMarkers: true }),
      {
        accessorKey: "id",
        header: "ID",
        meta: { label: "ID", cell: { variant: "ro-number" } },
        filterFn,
        enableEditing: false,
        size: 90,
      },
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
        accessorKey: "discountedPrice",
        header: "Discounted",
        meta: { label: "Discounted price", cell: { variant: "number", min: 0, step: 0.01 } },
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
        accessorKey: "hidden",
        header: "Hidden",
        meta: { label: "Hidden", cell: { variant: "checkbox" } },
        filterFn,
        size: 90,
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
        accessorKey: "daraz_id",
        header: "Daraz ID",
        meta: { label: "Daraz ID", cell: { variant: "number", min: 0, step: 1 } },
        filterFn,
        size: 120,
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

  // Fullscreen image preview from the grid's image cell
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!previewUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewUrl(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewUrl]);

  const gridContext = React.useMemo<GridRowContextValue>(
    () => ({
      onPreviewImage: (url) => setPreviewUrl(url),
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
    [setPreviewUrl],
  );

  const { table, ...dataGridProps } = useDataGrid<ProductRow>({
    data,
    columns,
    onDataChange: handleDataChange,
    getRowId: (row) => String(row.id),
    rowHeight: "extra-tall",
    enableSearch: true,
    initialState: {
      sorting: [{ id: "name", desc: false }],
      columnPinning: { left: [], right: ["actions"] },
    },
  });

  // Selection lives in the grid's own store; the hook re-renders us on change.
  const selectedIds = table.getSelectedRowModel().rows.map((r) => r.original.id);

  const [fillRef, fillHeight] = useElementHeight<HTMLDivElement>();

  return (
    <CellHighlightProvider highlights={highlights}>
      <GridRowProvider value={gridContext}>
        {/* Toolbar */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div role="toolbar" className="flex items-center gap-2 shrink-0 p-4 md:px-6 flex-wrap">
            {toolbarActions && (
              <div className="flex items-center gap-2 flex-wrap">{toolbarActions}</div>
            )}
            {/* Rewrite popover */}
            <Popover open={rewritePopoverOpen} onOpenChange={setRewritePopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" disabled={selectedIds.length === 0} className="gap-2">
                  {rewriting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {rewriting ? "Bulk Rewriting..." : "Bulk Rewrite"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="start">
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <label className="text-xs font-medium text-muted-foreground">Source</label>
                    <select
                      value={rewriteSource}
                      onChange={(e) => {
                        const v = e.target.value as typeof rewriteSource;
                        setRewriteSource(v);
                        setRewriteAction(v === "ai" ? "rewrite_descriptions" : "product_description");
                      }}
                      disabled={rewriting}
                      className="h-8 text-xs rounded-md border border-border bg-background px-2 text-foreground"
                    >
                      <option value="ai">Rewrite with AI</option>
                      <option value="daraz">Import from Daraz</option>
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <label className="text-xs font-medium text-muted-foreground">Field</label>
                    <select
                      value={rewriteAction}
                      onChange={(e) => setRewriteAction(e.target.value)}
                      disabled={rewriting}
                      className="h-8 text-xs rounded-md border border-border bg-background px-2 text-foreground"
                    >
                      {rewriteSource === "ai" ? (
                        <>
                          <option value="rewrite_skus">SKUs</option>
                          <option value="rewrite_titles">Titles</option>
                          <option value="recategorize">Category</option>
                          <option value="rewrite_descriptions">Descriptions</option>
                          <option value="rewrite_highlights">Highlights</option>
                          <option value="generate_tags">Tags</option>
                        </>
                      ) : (
                        <>
                          <option value="name">Titles</option>
                          <option value="sku">SKUs</option>
                          <option value="product_description">Descriptions</option>
                          <option value="highlights">Highlights</option>
                          <option value="images">Images</option>
                          <option value="prices">Prices</option>
                          <option value="dimensions">Dimensions &amp; weights</option>
                          <option value="variants">Variants</option>
                        </>
                      )}
                    </select>
                  </div>
                  {rewriteSource === "ai" && (
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      Batch size
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={batchSize}
                        onChange={(e) => setBatchSize(Number(e.target.value))}
                        disabled={rewriting}
                        className="h-8 w-16 text-xs rounded-md border border-border bg-background px-2 text-foreground"
                      />
                    </label>
                  )}
                  {rewriteSource === "daraz" && rewriteAction === "dimensions" && (
                    <span className="text-[11px] text-muted-foreground">
                      Skipped for variant products with differing packages.
                    </span>
                  )}
                  <Button onClick={handleRewrite} disabled={rewriting || selectedIds.length === 0} size="sm" className="gap-2 w-full">
                    {rewriting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {rewriting ? "Rewriting..." : `Rewrite Selected (${selectedIds.length})`}
                  </Button>
                  {rewriteMessage && <span className="text-xs text-muted-foreground">{rewriteMessage}</span>}
                </div>
              </PopoverContent>
            </Popover>
            {/* Bulk Price Update popover */}
            <Popover open={pricePopoverOpen} onOpenChange={setPricePopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" disabled={selectedIds.length === 0} className="gap-2">
                  <DollarSign className="w-3.5 h-3.5" />
                  Bulk Price
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="start">
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <label className="text-xs font-medium text-muted-foreground">Percentage</label>
                    <input
                      type="number"
                      value={pricePercentage}
                      onChange={(e) => setPricePercentage(Number(e.target.value))}
                      className="h-8 text-xs rounded-md border border-border bg-background px-2 text-foreground"
                      placeholder="-15 for 15% off"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      Negative = discount, Positive = increase
                    </span>
                  </div>
                  <div className="grid gap-2">
                    <label className="text-xs font-medium text-muted-foreground">Apply to</label>
                    <select
                      value={priceTarget}
                      onChange={(e) => setPriceTarget(e.target.value as PriceTarget)}
                      className="h-8 text-xs rounded-md border border-border bg-background px-2 text-foreground"
                    >
                      <option value="price">Price only</option>
                      <option value="special_price">Special Price only</option>
                      <option value="both">Both</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      size="sm"
                      checked={charmRounding}
                      onCheckedChange={setCharmRounding}
                    />
                    <label className="text-xs">Charm pricing (round to 9/5)</label>
                  </div>
                  <div className="grid gap-1 rounded-lg border bg-muted/50 p-2.5">
                    <span className="text-[11px] font-medium text-muted-foreground mb-1">Preview</span>
                    {computePreview().length === 0 ? (
                      <span className="text-[11px] text-muted-foreground">No prices to preview</span>
                    ) : (
                      <div className="space-y-0.5">
                        {computePreview().slice(0, 3).map((p, i) => (
                          <div key={i} className="flex justify-between text-[11px]">
                            <span className="truncate max-w-30">{p.name}</span>
                            <span className="text-muted-foreground">{p.before}</span>
                            <span className="font-medium">{p.after}</span>
                          </div>
                        ))}
                        {computePreview().length > 3 && (
                          <span className="text-[11px] text-muted-foreground">
                            +{computePreview().length - 3} more...
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <Button onClick={handleBulkPriceUpdate} disabled={pricing || selectedIds.length === 0} size="sm" className="gap-2 w-full">
                    {pricing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {pricing ? "Updating..." : `Apply to ${selectedIds.length} product(s)`}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            {!rewriting && Object.keys(highlights).length > 0 && (
              <>
                <span className="text-xs text-muted-foreground">
                  {Object.keys(highlights).length} cell(s) highlighted
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearHighlights();
                    toast.success("Highlights cleared");
                  }}
                >
                  Clear
                </Button>
              </>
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
        {previewUrl && (
          <div
            className="fixed inset-0 z-50 bg-charcoal/80 backdrop-blur-sm flex items-center justify-center p-8 cursor-zoom-out"
            onClick={() => setPreviewUrl(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt=""
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </GridRowProvider>
    </CellHighlightProvider>
  );
}
