"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "cn";
import {
  Plus,
  Trash2,
  Upload,
  Tag,
  Image as ImageIcon,
  Loader2,
  Info,
  Layers,
  MessageCircle,
  Ruler,
  Boxes,
  Save,
  Settings2,
  ExternalLink,
  CheckCircle2,
  XIcon,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorNamePicker } from "@/components/admin/ColorNamePicker";
import { MULTICOLOR_HEX, isMulticolorHex } from "@/lib/colors";
import { Field, SectionHeading } from "@/components/ui/admin-form";
import { useImageUpload } from "@/hooks/useImageUpload";
import type { DimensionUnit, ProductVariant, WeightUnit, CustomizationOption, Category, Product as ProductType } from "@/lib/types";
import {
  createProduct,
  updateProduct,
  saveDarazDraftAction,
  OptionInput,
  OptionValueInput,
  EditVariantInput,
} from "./actions";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import {
  groupVariantsByImages,
  tagColumns,
  type TagPoint,
  type ImageTags,
  type VariantTagMap,
} from "@/lib/variant-tags";
import { SharedPhotoTagger } from "./SharedPhotoTagger";
import { ProductFormChat, type Message as ChatMessage } from "./ProductFormChat";
import { ProductClient } from "@/app/product/[slug]/ProductClient";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ProductCard } from "@/components/ui/ProductCard";


function generateCombinations(options: OptionInput[]): Record<string, string>[] {
  if (options.length === 0) return [{}];
  const [first, ...rest] = options;
  const subCombos = generateCombinations(rest);
  if (first.values.length === 0) return subCombos;
  const result: Record<string, string>[] = [];
  for (const val of first.values) {
    for (const sub of subCombos) {
      result.push({ [first.name]: val.value, ...sub });
    }
  }
  return result;
}

// ── Reusable segmented toggle ────────────────────────────────────────────────

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-md border border-border bg-muted/30 p-0.5">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={
            "rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors " +
            (value === opt.value
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground")
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({
  icon: Icon,
  message,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/10 py-8 text-center">
      <Icon className="h-5 w-5 text-muted-foreground/60" />
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="text-xs font-medium text-primary hover:text-primary/80">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

type VariantRowData = Partial<{
  price: ProductVariant["price"];
  cost: ProductVariant["cost"];
  weight: ProductVariant["weight"];
  length: ProductVariant["length"];
  width: ProductVariant["width"];
  height: ProductVariant["height"];
  stock: ProductVariant["stock"];
  sku: ProductVariant["sku"];
}>;

type CategoryOption = {
  id: number;
  name: string;
  parent?: { id: number; name: string } | null;
};

const categoryOptionLabel = (c: CategoryOption) =>
  c.parent ? `${c.parent.name} › ${c.name}` : c.name;

// Combobox is string-based; category labels map 1:1 to ids via a lookup.
const categoryItems = (categories: CategoryOption[]) =>
  categories
    .slice()
    .sort((a, b) => categoryOptionLabel(a).localeCompare(categoryOptionLabel(b)))
    .map(c => categoryOptionLabel(c));
const categoryLabelToId = (categories: CategoryOption[], label: string) =>
  categories.find(c => categoryOptionLabel(c) === label)?.id ?? null;

// Shape the edit page hands in, pre-normalized from the DB row. Deliberately
// mirrors the internal form state as closely as possible so loading an
// existing product is just "seed useState with this" rather than a separate
// transform step scattered through the component.
export interface ExistingProductData {
  productId: number;
  name: string;
  slug: string;
  categoryId: string;
  productDescription: string;
  highlights: string;
  tags: string;
  isHidden: boolean;
  daraz_id?: number | null;
  productImages: string[];
  options: OptionInput[];
  // Keyed the same way the form keys everything internally: JSON.stringify
  // of the option-value combination, e.g. {"Color":"Red","Size":"M"}.
  variantDataMap: Record<string, VariantRowData & { id?: number }>;
  // Keyed by JSON.stringify of ONLY the has_images option values in a
  // combination (e.g. {"Color":"Red"} even if Size also exists), so every
  // variant sharing that sub-combo resolves to the same image list.
  variantImagesMap: Record<string, string[]>;
  // Admin-set differentiation tags, keyed by the variant's full comboKey
  // (same key variantDataMap uses) → image URL → {x, y} fractions.
  variantTagMap: VariantTagMap;
  productDefaults: VariantRowData;
  weightUnit: WeightUnit;
  dimensionUnit: DimensionUnit;
  dimensionsAtVariantLevel: boolean;
}

const getComboKey = (combo: Record<string, string>) => JSON.stringify(combo);

function buildSnapshot(state: {
  name: string;
  slug: string;
  categoryId: string;
  productDescription: string;
  highlights: string;
  tags: string;
  isHidden: boolean;
  darazId: string;
  options: OptionInput[];
  productImages: string[];
  productDefaults: VariantRowData;
  variantDataMap: Record<string, VariantRowData>;
  variantImagesMap: Record<string, string[]>;
  variantTagMap: VariantTagMap;
  weightUnit: WeightUnit;
  dimensionUnit: DimensionUnit;
  dimensionsAtVariantLevel: boolean;
}) {
  // A plain JSON string comparison is enough here — nothing in this state
  // is a function, Date, or anything else JSON can't round-trip faithfully,
  // and object key order stays stable within a single render session.
  return JSON.stringify(state);
}

export function ProductFormShared({
  categories,
  existingProduct,
  draftDarazId,
  initialView = "edit",
  initialMessages = [],
}: {
  categories: CategoryOption[];
  existingProduct?: ExistingProductData;
  /** When set, the form saves edits back to the Daraz draft instead of the products table. */
  draftDarazId?: string;
  /** Which tab to land on first. The Daraz draft page opens on the storefront preview. */
  initialView?: "edit" | "preview";
  /** Prior AI/admin thread to seed the chat rail with (e.g. a restored Daraz thread). */
  initialMessages?: ChatMessage[];
}) {
  const router = useRouter();
  const isEditMode = Boolean(existingProduct);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState<string>(existingProduct?.name ?? "");
  const [slug, setSlug] = useState<string>(existingProduct?.slug ?? "");
  const [categoryId, setCategoryId] = useState<string>(existingProduct?.categoryId ?? "");
  const [productDescription, setProductDescription] = useState<string>(existingProduct?.productDescription ?? "");
  const [highlights, setHighlights] = useState<string>(existingProduct?.highlights ?? "");
  const [tags, setTags] = useState<string>(existingProduct?.tags ?? "");
  const [isHidden, setIsHidden] = useState<boolean>(existingProduct?.isHidden ?? false);
  const [options, setOptions] = useState<OptionInput[]>(existingProduct?.options ?? []);
  const [productImages, setProductImages] = useState<string[]>(existingProduct?.productImages ?? []);
  const [productDefaults, setProductDefaults] = useState<VariantRowData>(existingProduct?.productDefaults ?? {});
  const [variantDataMap, setVariantDataMap] = useState<Record<string, VariantRowData & { id?: number }>>(
    existingProduct?.variantDataMap ?? {}
  );
  const [variantImagesMap, setVariantImagesMap] = useState<Record<string, string[]>>(
    existingProduct?.variantImagesMap ?? {}
  );
  const [variantTagMap, setVariantTagMap] = useState<VariantTagMap>(
    existingProduct?.variantTagMap ?? {}
  );
  const { pending, pendingCount, uploadImages } = useImageUpload();
  const pendingMain = pending.filter(p => !p.group);
  const [hiddenComboKeys, setHiddenComboKeys] = useState<Record<string, boolean>>({});
  const [bulkVariantValues, setBulkVariantValues] = useState<VariantRowData>({});
  const [view, setView] = useState<"edit" | "card" | "preview">(initialView);
  const [chatOpen, setChatOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [draftBusy, setDraftBusy] = useState<"list" | "discard" | null>(null);
  const [listedSlug, setListedSlug] = useState<string | null>(null);
  const [discarded, setDiscarded] = useState(false);

  // Draft-only review actions: list the product on the site, or discard the draft.
  const handleDraftReview = async (action: "list" | "discard") => {
    if (!draftDarazId || draftBusy) return;
    setDraftBusy(action);
    const res = await fetch("/api/admin/daraz/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, darazId: draftDarazId }),
    }).catch(() => null);
    const r = res?.ok
      ? ((await res.json()) as {
        ok?: boolean;
        listed?: { id: number; slug: string } | null;
        discarded?: boolean;
        error?: string | null;
      })
      : null;
    setDraftBusy(null);
    if (!r?.ok) {
      toast.error(r?.error ?? "Review action failed");
      return;
    }
    if (action === "list" && r.listed?.slug) {
      setListedSlug(r.listed.slug);
      toast.success("Listed — the draft is now live on the site");
    } else if (action === "discard" && r.discarded) {
      setDiscarded(true);
      toast.success("Discarded — removed from the pipeline");
    }
  };

  // Original image URLs at load time, so the update action can tell which
  // ones were removed during this edit session (see keptProductImageUrls).
  const originalImageUrlsRef = useRef<string[]>(existingProduct?.productImages ?? []);
  const [darazId, setDarazId] = useState(existingProduct?.daraz_id ? String(existingProduct.daraz_id) : "");

  // Drag and drop state for images
  const [draggedItem, setDraggedItem] = useState<{ type: 'main' | 'variant'; index: number; key?: string; url: string } | null>(null);

  const handleDropImage = (targetType: 'main' | 'variant', targetIndex: number, targetKey?: string) => {
    if (!draggedItem) return;
    const { type: source, index: sourceIndex, key: sourceKey, url } = draggedItem;

    if (source === targetType && sourceKey === targetKey) {
      if (sourceIndex === targetIndex) return; // Same item
      if (source === 'main') {
        setProductImages(prev => {
          const next = [...prev];
          next.splice(sourceIndex, 1);
          next.splice(targetIndex, 0, url);
          return next;
        });
      } else {
        setVariantImagesMap(prev => {
          const next = [...(prev[sourceKey!] ?? [])];
          next.splice(sourceIndex, 1);
          next.splice(targetIndex, 0, url);
          return { ...prev, [sourceKey!]: next };
        });
      }
    } else {
      // Cross-list move
      if (source === 'main') {
        setProductImages(prev => prev.filter((_, i) => i !== sourceIndex));
      } else {
        setVariantImagesMap(prev => ({
          ...prev,
          [sourceKey!]: (prev[sourceKey!] ?? []).filter((_, i) => i !== sourceIndex)
        }));
      }

      if (targetType === 'main') {
        setProductImages(prev => {
          const next = [...prev];
          next.splice(targetIndex, 0, url);
          return next;
        });
      } else {
        setVariantImagesMap(prev => {
          const next = [...(prev[targetKey!] ?? [])];
          next.splice(targetIndex, 0, url);
          return { ...prev, [targetKey!]: next };
        });
      }
    }
    setDraggedItem(null);
  };

  // Weight & dimensions: shared units, and whether they're set once for the
  // whole product or individually for every variant.
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(existingProduct?.weightUnit ?? "kg");
  const [dimensionUnit, setDimensionUnit] = useState<DimensionUnit>(existingProduct?.dimensionUnit ?? "cm");
  const [dimensionsAtVariantLevel, setDimensionsAtVariantLevel] = useState<boolean>(
    existingProduct?.dimensionsAtVariantLevel ?? false
  );

  const combinations = useMemo(
    () => generateCombinations(options.filter(o => o.name && o.values.some(v => v.value))),
    [options]
  );

  const hasRealVariantCombinations = combinations.length > 1 || (combinations.length === 1 && Object.keys(combinations[0]).length > 0);

  const shouldShowDefaultValues = !hasRealVariantCombinations;

  // Weight & dimensions live on the variant table only when there is more
  // than one real variant AND the person has opted into per-variant values.
  const dimensionsOnVariantTable = hasRealVariantCombinations && dimensionsAtVariantLevel;

  // Per-option filters for variant values table
  const [variantFilters, setVariantFilters] = useState<Record<string, string>>({});

  const clearVariantFilters = useCallback(() => setVariantFilters({}), []);

  // Duplicate option-group names (across groups) and duplicate values
  // (within a group) would collide on the same variant combo, so flag them.
  const optionErrors = useMemo(() => {
    const nameCount = new Map<string, number>();
    options.forEach(o => {
      const n = o.name.trim();
      if (n) nameCount.set(n, (nameCount.get(n) ?? 0) + 1);
    });
    return options.map(opt => {
      const valueCount = new Map<string, number>();
      opt.values.forEach(v => {
        const t = v.value.trim();
        if (t) valueCount.set(t, (valueCount.get(t) ?? 0) + 1);
      });
      return {
        dupName: (nameCount.get(opt.name.trim()) ?? 0) > 1,
        dupValues: Array.from(new Set(opt.values.map(v => v.value.trim()).filter(t => t && (valueCount.get(t) ?? 0) > 1))),
      };
    });
  }, [options]);

  useEffect(() => {
    // Clear filter values when option values change to avoid stale selections
    const activeOptionNames = new Set(options.map(o => o.name).filter(Boolean) as string[]);
    let shouldUpdate = false;
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(variantFilters)) {
      if (activeOptionNames.has(k) && v) {
        next[k] = v;
      } else {
        shouldUpdate = true;
      }
    }
    if (shouldUpdate) {
      setVariantFilters(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  const visibleCombinations = useMemo(() => {
    return combinations.filter(combo => {
      if (hiddenComboKeys[getComboKey(combo)]) return false;
      for (const [optionName, filterValue] of Object.entries(variantFilters)) {
        if (!filterValue) continue;
        if (combo[optionName] !== filterValue) return false;
      }
      return true;
    });
  }, [combinations, hiddenComboKeys, variantFilters]);
  const hiddenCount = Object.values(hiddenComboKeys).filter(Boolean).length;

  // Which option groups are flagged "Has Images" — only those groups (e.g.
  // Color, Design) get an upload picker; a group like Size never does, so
  // one upload covers every Size for the same Color/Design.
  const imageOptionNames = useMemo(
    () => options.filter(o => o.hasImages && o.name).map(o => o.name),
    [options]
  );

  const getImageComboKey = useCallback((combo: Record<string, string>) => {
    const picked: Record<string, string> = {};
    imageOptionNames.forEach(n => {
      if (combo[n] !== undefined) picked[n] = combo[n];
    });
    return JSON.stringify(picked);
  }, [imageOptionNames]);

  // One card per unique combination of ONLY the image-enabled option values,
  // deduped across every full variant combination that shares it.
  const uniqueImageCombos = useMemo(() => {
    if (imageOptionNames.length === 0) return [];
    const seen = new Map<string, Record<string, string>>();
    for (const combo of combinations) {
      const key = getImageComboKey(combo);
      if (seen.has(key)) continue;
      const picked: Record<string, string> = {};
      imageOptionNames.forEach(n => {
        if (combo[n] !== undefined) picked[n] = combo[n];
      });
      seen.set(key, picked);
    }
    return Array.from(seen.entries()).map(([key, values]) => ({
      key,
      values,
      label: Object.values(values).join(" / "),
    }));
  }, [combinations, imageOptionNames, getImageComboKey]);

  // Only show image sub-combos where at least one full variant combination
  // is still visible (not hidden by the user via the trash button).
  const visibleImageCombos = useMemo(() => {
    if (uniqueImageCombos.length === 0) return [];
    return uniqueImageCombos.filter(imagCombo => {
      return combinations.some(combo => {
        const key = getComboKey(combo);
        if (hiddenComboKeys[key]) return false;
        return imageOptionNames.every(n => combo[n] === imagCombo.values[n]);
      });
    });
  }, [uniqueImageCombos, combinations, hiddenComboKeys, imageOptionNames]);

  // Shared photos: image sub-combos (only the has_images option values) that
  // share an identical image list, grouped. A group like has_images=false
  // (e.g. Size/Child/Adult) never changes what a variant's photos look like,
  // so it stays out of both the grouping and the differentiation labels.
  const sharedTagGroups = useMemo(
    () =>
      groupVariantsByImages(
        visibleImageCombos.map((ic) => ({
          comboKey: ic.key,
          combo: ic.values,
          images: variantImagesMap[ic.key] ?? [],
        }))
      ),
    [visibleImageCombos, variantImagesMap]
  );

  // Set (or, with no point, remove) one variant's tag on one photo. Empty
  // entries are dropped so add-then-remove doesn't leave the form dirty.
  const setVariantTag = (variantKey: string, url: string, point?: TagPoint) =>
    setVariantTagMap(prev => {
      const next = { ...(prev[variantKey] ?? {}) };
      if (point) next[url] = point;
      else delete next[url];
      const map = { ...prev, [variantKey]: next };
      if (Object.keys(next).length === 0) delete map[variantKey];
      return map;
    });

  // Tags a variant combo carries on save — only for photos it still uses.
  // The tag lives on the image sub-combo (has_images values) when such groups
  // exist; without them it falls back to the full combo key for legacy rows.
  const imageTagsFor = (combo: Record<string, string>, images: string[]): ImageTags | undefined => {
    const tags =
      imageOptionNames.length > 0
        ? variantTagMap[getImageComboKey(combo)]
        : variantTagMap[getComboKey(combo)];
    const out: ImageTags = {};
    for (const url of images) if (tags?.[url]) out[url] = tags[url];
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const buildVariantSku = (combo: Record<string, string>, prefix?: string | number | null): string => {
    const suffix = Object.values(combo)
      .filter(Boolean)
      .map(value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""))
      .filter(Boolean)
      .join("-");

    const base = String(prefix ?? "").trim();
    if (!base && !suffix) return "";
    return base ? `${base}${suffix ? `-${suffix}` : ""}` : suffix;
  };

  const getAutoGeneratedSku = (combo: Record<string, string>): string => buildVariantSku(combo, bulkVariantValues.sku);

  // Columns shown in the variant table. Weight/length/width/height only
  // appear here when dimensions are set per variant.
  const variantTableFields = useMemo(
    () =>
      (dimensionsOnVariantTable
        ? ["price", "cost", "weight", "length", "width", "height", "stock", "sku"]
        : ["price", "cost", "stock", "sku"]) as (keyof VariantRowData)[],
    [dimensionsOnVariantTable]
  );

  const variantFieldLabels = useMemo<Record<keyof VariantRowData, string>>(() => ({
    price: "Price *",
    cost: "Cost",
    weight: `Weight (${weightUnit})`,
    length: `Length (${dimensionUnit})`,
    width: `Width (${dimensionUnit})`,
    height: `Height (${dimensionUnit})`,
    stock: "Stock *",
    sku: "SKU",
  }), [weightUnit, dimensionUnit]);

  const requiredVariantFields: (keyof VariantRowData)[] = ["price", "stock"];

  const bulkVariantFieldConfig = useMemo(() => {
    return variantTableFields.map(field => [
      field,
      variantFieldLabels[field],
      field === "sku" ? "text" : "number",
      field === "sku" || field === "stock" ? undefined : "0.01",
    ] as [keyof VariantRowData, string, "number" | "text", string | undefined]);
  }, [variantTableFields, variantFieldLabels]);

  const updateVariantField = (key: string, field: keyof VariantRowData, value: string) => {
    setVariantDataMap(prev => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? {}),
        [field]: field === "sku"
          ? value
          : field === "cost"
            ? (value === "" ? null : Number(value))
            : value === ""
              ? undefined
              : Number(value),
      },
    }));
  };

  const updateProductDefaultField = (field: keyof VariantRowData, value: string) => {
    setProductDefaults(prev => ({
      ...prev,
      [field]: field === "sku"
        ? value
        : value === ""
          ? undefined
          : Number(value),
    }));
  };

  const handleVariantComboImageUpload = (files: FileList | null, comboKey: string) => {
    uploadImages({
      files,
      group: comboKey,
      onResolved: url => {
        setVariantImagesMap(prev => ({
          ...prev,
          [comboKey]: Array.from(new Set([...(prev[comboKey] ?? []), url])),
        }));
      },
    });
  };

  const handleProductImageUpload = (files: FileList | null) => {
    uploadImages({
      files,
      onResolved: url => {
        setProductImages(prev => Array.from(new Set([...prev, url])));
      },
    });
  };

  const handlePasteImage = async (e: ClipboardEvent<HTMLDivElement>) => {
    if (!e.clipboardData.files?.length) return;
    e.preventDefault();
    await handleProductImageUpload(e.clipboardData.files);
  };

  const handlePasteVariantImage = (comboKey: string) => async (e: ClipboardEvent<HTMLDivElement>) => {
    if (!e.clipboardData.files?.length) return;
    e.preventDefault();
    await handleVariantComboImageUpload(e.clipboardData.files, comboKey);
  };

  const applyGeneratedProductData = (payload: {
    name?: string;
    slug?: string;
    category?: string;
    productDescription?: string;
    highlights?: string[] | string;
    tags?: string[];
    productImages?: string[];
    productDefaults?: VariantRowData;
    weightUnit?: WeightUnit;
    dimensionUnit?: DimensionUnit;
    dimensionsAtVariantLevel?: boolean;
    options?: OptionInput[];
    variants?: Array<{
      optionValues?: Record<string, string>;
      price?: number | null;
      cost?: number | null;
      weight?: number | null;
      length?: number | null;
      width?: number | null;
      height?: number | null;
      stock?: number | null;
      sku?: string | null;
    }>;
  }) => {
    const matchedCategory = categories.find(category => category.name.toLowerCase() === (payload.category ?? "").toLowerCase());

    setName(payload.name ?? "");
    setSlug(payload.slug ?? "");
    setCategoryId(matchedCategory ? String(matchedCategory.id) : "");
    setProductDescription(payload.productDescription ?? "");
    setHighlights(Array.isArray(payload.highlights) ? payload.highlights.join("\n") : (payload.highlights ?? ""));
    setTags((payload.tags ?? []).join(", "));
    setProductImages(payload.productImages ?? []);
    setProductDefaults(payload.productDefaults ?? {});
    if (payload.weightUnit) setWeightUnit(payload.weightUnit);
    if (payload.dimensionUnit) setDimensionUnit(payload.dimensionUnit);
    if (typeof payload.dimensionsAtVariantLevel === "boolean") setDimensionsAtVariantLevel(payload.dimensionsAtVariantLevel);

    const normalizedOptions = (payload.options ?? []).map(option => ({
      ...option,
      hasImages: Boolean(option.hasImages),
      values: (option.values ?? []).map(value => ({
        value: value.value,
      })),
    }));

    const combos = normalizedOptions.length
      ? normalizedOptions.reduce((acc, o) => acc * Math.max(o.values.length, 1), 1)
      : 1;

    if (combos <= 1) {
      // No real variation — the AI emitted a single "variant" that is really
      // just product-level info. Flatten it into product defaults and skip
      // the variant table entirely.
      const single = (payload.variants ?? [])[0];
      setOptions([]);
      setVariantDataMap({});
      if (single) {
        setProductDefaults({
          ...(payload.productDefaults ?? {}),
          price: single.price ?? payload.productDefaults?.price,
          cost: single.cost ?? payload.productDefaults?.cost ?? null,
          weight: single.weight ?? payload.productDefaults?.weight,
          length: single.length ?? payload.productDefaults?.length,
          width: single.width ?? payload.productDefaults?.width,
          height: single.height ?? payload.productDefaults?.height,
          stock: single.stock ?? payload.productDefaults?.stock,
          sku: single.sku ?? payload.productDefaults?.sku,
        });
      } else {
        setProductDefaults(payload.productDefaults ?? {});
      }
      setHiddenComboKeys({});
      setBulkVariantValues({});
      return;
    }

    setOptions(normalizedOptions);

    // AI-generated fill always describes a fresh set of variants, so any
    // existing DB ids from an edit-mode load are intentionally dropped here
    // — this is "regenerate everything from the prompt," not a partial
    // patch, and keeping stale ids around would make the save path think
    // these are updates to variants that no longer correspond to anything.
    const nextVariantDataMap: Record<string, VariantRowData> = {};
    (payload.variants ?? []).forEach(variant => {
      const comboKey = getComboKey(variant.optionValues ?? {});
      nextVariantDataMap[comboKey] = {
        price: variant.price ?? undefined,
        cost: variant.cost ?? undefined,
        weight: variant.weight ?? undefined,
        length: variant.length ?? undefined,
        width: variant.width ?? undefined,
        height: variant.height ?? undefined,
        stock: variant.stock ?? undefined,
        sku: variant.sku ?? undefined,
      };
    });

    setVariantDataMap(nextVariantDataMap);
    setHiddenComboKeys({});
    setBulkVariantValues({});
  };

  const handleChatSend = async (text: string, history: ChatMessage[]): Promise<string | null> => {
    if (!text.trim()) return null;
    try {
      const currentProduct = buildCurrentProductPayload();
      const response = await fetch("/api/admin/ai-product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text,
          categories: categories.map(c => c.name),
          currentProduct,
          messages: history.map(m => ({
            role: m.role === "admin" ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate product details");
      applyGeneratedProductData(data);
      return typeof data.message === "string" && data.message.trim() ? data.message : null;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate product details";
      toast.error(message);
      return null;
    }
  };

  const buildCurrentProductPayload = () => {
    const dimsAtProductLevel = !dimensionsOnVariantTable;

    const productDefaultsValues = {
      price: Number(productDefaults.price) || 0,
      cost: productDefaults.cost == null ? null : Number(productDefaults.cost),
      weight: dimsAtProductLevel ? (productDefaults.weight == null ? null : Number(productDefaults.weight)) : null,
      length: dimsAtProductLevel ? (productDefaults.length == null ? null : Number(productDefaults.length)) : null,
      width: dimsAtProductLevel ? (productDefaults.width == null ? null : Number(productDefaults.width)) : null,
      height: dimsAtProductLevel ? (productDefaults.height == null ? null : Number(productDefaults.height)) : null,
      stock: Number(productDefaults.stock) || 0,
      sku: String(productDefaults.sku ?? ""),
    };

    const variants = hasRealVariantCombinations
      ? visibleCombinations.map(combo => {
        const key = getComboKey(combo);
        const data = variantDataMap[key] || {};
        return {
          optionValues: combo,
          price: data.price ?? productDefaultsValues.price,
          cost: data.cost ?? productDefaultsValues.cost,
          weight: data.weight ?? productDefaultsValues.weight,
          length: data.length ?? productDefaultsValues.length,
          width: data.width ?? productDefaultsValues.width,
          height: data.height ?? productDefaultsValues.height,
          stock: data.stock ?? productDefaultsValues.stock,
          sku: data.sku ? String(data.sku) : buildVariantSku(combo, ""),
        };
      })
      : [];

    const matchedCategory = categories.find(c => String(c.id) === categoryId);

    return {
      name,
      slug,
      category: matchedCategory?.name ?? "",
      productDescription,
      highlights: highlights.split("\n").filter(Boolean),
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      productImages: productImages.filter(Boolean),
      productDefaults: productDefaultsValues,
      options: options.map(o => ({
        name: o.name,
        hasImages: o.hasImages,
        values: (o.values ?? []).map(v => ({ value: v.value })),
      })),
      variants,
    };
  };

  // ── Storefront preview (from live form state) ────────────────────────────

  const buildPreviewCategories = (): Category[] =>
    categories.map(c => ({
      id: c.id,
      name: c.name,
      slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
      description: null,
      image_url: null,
      parent_id: c.parent?.id ?? null,
      sort_order: 0,
      hidden: false,
    }));

  const buildPreviewProduct = (): ProductType => {
    const dimsAtProductLevel = !dimensionsOnVariantTable;

    const productDefaultsValues = {
      price: Number(productDefaults.price) || 0,
      cost: productDefaults.cost == null ? null : Number(productDefaults.cost),
      weight: dimsAtProductLevel ? (productDefaults.weight == null ? null : Number(productDefaults.weight)) : null,
      length: dimsAtProductLevel ? (productDefaults.length == null ? null : Number(productDefaults.length)) : null,
      width: dimsAtProductLevel ? (productDefaults.width == null ? null : Number(productDefaults.width)) : null,
      height: dimsAtProductLevel ? (productDefaults.height == null ? null : Number(productDefaults.height)) : null,
      stock: Number(productDefaults.stock) || 0,
      sku: String(productDefaults.sku ?? ""),
    };

    const variants: ProductVariant[] = hasRealVariantCombinations
      ? visibleCombinations.map(combo => {
        const key = getComboKey(combo);
        const data = variantDataMap[key] || {};
        const imageKey = getImageComboKey(combo);
        return {
          id: 0,
          product_id: existingProduct?.productId ?? 0,
          price: data.price ?? productDefaultsValues.price,
          cost: data.cost ?? productDefaultsValues.cost,
          weight: dimsAtProductLevel ? productDefaultsValues.weight : (data.weight ?? null),
          weight_unit: weightUnit,
          length: dimsAtProductLevel ? productDefaultsValues.length : (data.length ?? null),
          width: dimsAtProductLevel ? productDefaultsValues.width : (data.width ?? null),
          height: dimsAtProductLevel ? productDefaultsValues.height : (data.height ?? null),
          dimension_unit: dimensionUnit,
          stock: data.stock ?? productDefaultsValues.stock,
          sku: data.sku ? String(data.sku) : buildVariantSku(combo, ""),
          options: combo,
          images: variantImagesMap[imageKey] ?? [],
          imageTags: imageTagsFor(combo, variantImagesMap[imageKey] ?? []),
        };
      })
      : [];

    // Customization type is inferred from the option name the way the live
    // storefront types come out of mapProduct (color/size/material).
    const optionType = (name: string): "color" | "size" | "material" => {
      const lower = name.toLowerCase();
      if (lower.includes("color") || lower.includes("colour")) return "color";
      if (lower.includes("size")) return "size";
      return "material";
    };

    const customizations: CustomizationOption[] = options
      .filter(o => o.name && (o.values ?? []).some(v => v.value))
      .map(o => ({
        type: optionType(o.name),
        label: o.name,
        isRequired: true,
        hasImages: o.hasImages,
        options: (o.values ?? []).filter(v => v.value).map(v => ({ value: v.value, label: v.value, ...(v.hex ? { hex: v.hex } : {}) })),
      }));

    let minPrice = Infinity;
    let totalStock = 0;
    let inStock = false;
    let baseSku = "";

    if (variants.length === 0) {
      // Same unpriced-0 handling as the storefront's mapProduct: a 0 price
      // means "unpriced" and never wins as the displayed minimum.
      minPrice = productDefaultsValues.price > 0 ? productDefaultsValues.price : 0;
      totalStock = productDefaultsValues.stock;
      if (totalStock > 0) inStock = true;
      baseSku = productDefaultsValues.sku;
    }

    for (const v of variants) {
      // Mirror mapProduct: an unpriced variant (0/undefined) is skipped when
      // computing the min, so the preview card matches the real storefront
      // instead of collapsing to ₨0 when any variant row is empty.
      const vPrice = v.price != null && v.price > 0 ? v.price : null;
      if (vPrice !== null && vPrice < minPrice) {
        minPrice = vPrice;
      }
      totalStock += v.stock;
      if (v.stock > 0) inStock = true;
      if (!baseSku) baseSku = v.sku;
    }

    if (minPrice === Infinity) minPrice = 0;

    const matchedCategory = categories.find(c => String(c.id) === categoryId);

    return {
      id: existingProduct?.productId ?? 0,
      name,
      slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
      product_description: productDescription || null,
      highlights: highlights || null,
      price: minPrice,
      cost: dimsAtProductLevel ? productDefaultsValues.cost : null,
      weight: dimsAtProductLevel ? productDefaultsValues.weight : null,
      weight_unit: weightUnit,
      length: dimsAtProductLevel ? productDefaultsValues.length : null,
      width: dimsAtProductLevel ? productDefaultsValues.width : null,
      height: dimsAtProductLevel ? productDefaultsValues.height : null,
      dimension_unit: dimensionUnit,
      daraz_id: darazId ? Number(darazId) : null,
      category_id: matchedCategory?.id ?? null,
      categorySlug: matchedCategory?.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
      categoryName: matchedCategory?.name,
      images: productImages.filter(Boolean),
      hidden: isHidden,
      inStock,
      stockQuantity: totalStock,
      sku: baseSku,
      salesCount: 0,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      dimensions_at_variant_level: dimensionsOnVariantTable,
      customizations,
      variants,
    };
  };

  const handleApplyVariantFieldToAll = (field: keyof VariantRowData) => {
    if (visibleCombinations.length === 0) return;

    const fieldValue = bulkVariantValues[field];
    const hasValue = fieldValue !== undefined && fieldValue !== null && fieldValue !== "";
    if (!hasValue) return;

    setVariantDataMap(prev => {
      const next = { ...prev };
      visibleCombinations.forEach(combo => {
        const key = getComboKey(combo);
        const current = prev[key] ?? {};

        if (field === "sku") {
          next[key] = {
            ...current,
            sku: getAutoGeneratedSku(combo),
          };
          return;
        }

        const parsedValue = Number(fieldValue);

        next[key] = {
          ...current,
          [field]: parsedValue,
        } as VariantRowData;
      });
      return next;
    });
  };

  // ── Dirty-state tracking ────────────────────────────────────────────────

  const [initialSnapshot, setInitialSnapshot] = useState<string>(
    buildSnapshot({
      name: existingProduct?.name ?? "",
      slug: existingProduct?.slug ?? "",
      categoryId: existingProduct?.categoryId ?? "",
      productDescription: existingProduct?.productDescription ?? "",
      highlights: existingProduct?.highlights ?? "",
      tags: existingProduct?.tags ?? "",
      isHidden: existingProduct?.isHidden ?? false,
      darazId: existingProduct?.daraz_id ? String(existingProduct.daraz_id) : "",
      options: existingProduct?.options ?? [],
      productImages: existingProduct?.productImages ?? [],
      productDefaults: existingProduct?.productDefaults ?? {},
      variantDataMap: existingProduct?.variantDataMap ?? {},
      variantImagesMap: existingProduct?.variantImagesMap ?? {},
      variantTagMap: existingProduct?.variantTagMap ?? {},
      weightUnit: existingProduct?.weightUnit ?? "kg",
      dimensionUnit: existingProduct?.dimensionUnit ?? "cm",
      dimensionsAtVariantLevel: existingProduct?.dimensionsAtVariantLevel ?? false,
    })
  );

  const currentSnapshot = buildSnapshot({
    name, slug, categoryId, productDescription, highlights, tags,
    isHidden, darazId, options, productImages, productDefaults,
    variantDataMap, variantImagesMap, variantTagMap, weightUnit, dimensionUnit, dimensionsAtVariantLevel,
  });

  const isDirty = currentSnapshot !== initialSnapshot;

  const { setClean } = useUnsavedChangesGuard(isDirty);

  const markSaved = () => {
    setInitialSnapshot(currentSnapshot);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (!name) throw new Error("Product name is required");

      // Weight & dimensions belong on the product row only when they are not
      // being captured per variant — otherwise leave them null so a stray
      // leftover value can't leak in as a false "shared" value.
      const dimsAtProductLevel = !dimensionsOnVariantTable;

      const productDefaultsValues = {
        price: Number(productDefaults.price) || 0,
        cost: productDefaults.cost == null ? null : Number(productDefaults.cost),
        weight: dimsAtProductLevel ? (productDefaults.weight == null ? null : Number(productDefaults.weight)) : null,
        length: dimsAtProductLevel ? (productDefaults.length == null ? null : Number(productDefaults.length)) : null,
        width: dimsAtProductLevel ? (productDefaults.width == null ? null : Number(productDefaults.width)) : null,
        height: dimsAtProductLevel ? (productDefaults.height == null ? null : Number(productDefaults.height)) : null,
        stock: Number(productDefaults.stock) || 0,
        sku: String(productDefaults.sku ?? ""),
      };

      // No real option combinations → no variant rows at all. Price, stock,
      // SKU and dimensions live on the product row itself (see mapProduct's
      // zero-variant fallback); creating a phantom `{}` variant would shadow
      // those product columns and block product-level stock edits later.
      const variants: EditVariantInput[] = hasRealVariantCombinations
        ? visibleCombinations.map(combo => {
          const key = getComboKey(combo);
          const data = variantDataMap[key] || {};
          const imageKey = getImageComboKey(combo);
          const base: EditVariantInput = {
            optionValues: combo,
            price: data.price ?? productDefaultsValues.price,
            cost: data.cost ?? productDefaultsValues.cost,
            weight: data.weight ?? productDefaultsValues.weight,
            weight_unit: weightUnit,
            length: data.length ?? productDefaultsValues.length,
            width: data.width ?? productDefaultsValues.width,
            height: data.height ?? productDefaultsValues.height,
            dimension_unit: dimensionUnit,
            stock: data.stock ?? productDefaultsValues.stock,
            sku: data.sku ? String(data.sku) : buildVariantSku(combo, ""),
            images: variantImagesMap[imageKey] ?? [],
            imageTags: imageTagsFor(combo, variantImagesMap[imageKey] ?? []),
          };
          if (isEditMode && data.id != null) base.id = data.id;
          return base;
        })
        : [];

      if (draftDarazId) {
        // Manual edits go back into the Daraz draft (flat product shape, same
        // one buildWebsiteDraft writes) so the preview re-renders from them.
        const draftRecord: Record<string, unknown> = {
          name,
          slug: slug || undefined,
          product_description: productDescription || null,
          highlights: highlights || null,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          category_id: categoryId ? Number(categoryId) : null,
          price: productDefaultsValues.price,
          stock: hasRealVariantCombinations ? 0 : productDefaultsValues.stock,
          sku: hasRealVariantCombinations ? null : productDefaultsValues.sku,
          weight: dimensionsOnVariantTable ? null : productDefaultsValues.weight,
          length: dimensionsOnVariantTable ? null : productDefaultsValues.length,
          width: dimensionsOnVariantTable ? null : productDefaultsValues.width,
          height: dimensionsOnVariantTable ? null : productDefaultsValues.height,
          weight_unit: weightUnit,
          dimension_unit: dimensionUnit,
          dimensions_at_variant_level: dimensionsOnVariantTable,
          hidden: isHidden,
          product_images: productImages.filter(Boolean).map((image_url, i) => ({ image_url, sort_order: i })),
          product_options: options
            .filter((o) => o.name)
            .map((o) => ({
              name: o.name,
              has_images: o.hasImages,
              product_option_values: (o.values ?? []).map((v) => ({ value: v.value, hex: v.hex ?? null })),
            })),
          product_variants: variants.map((v) => ({
            price: v.price,
            weight: v.weight,
            length: v.length,
            width: v.width,
            height: v.height,
            stock: v.stock,
            sku: v.sku,
            variant_options: Object.entries(v.optionValues).map(([name, value]) => ({ name, value })),
            variant_images: v.images.map((url, i) => ({
              image_url: url,
              sort_order: i,
              ...tagColumns(v.imageTags?.[url]),
            })),
          })),
        };
        const result = await saveDarazDraftAction(draftDarazId, draftRecord);
        if (result.error) throw new Error(result.error);
        toast.success("Draft saved — previewing the updated listing.");
        markSaved();
        setClean();
        router.push(`/admin/products/daraz/${draftDarazId}`);
        router.refresh();
        return;
      }

      if (isEditMode && existingProduct) {
        const result = await updateProduct({
          productId: existingProduct.productId,
          name, slug,
          darazId: darazId ? Number(darazId) : undefined,
          categoryId: categoryId ? Number(categoryId) : null,
          productDescription, highlights,
          tags: tags.split(",").map(t => t.trim()).filter(Boolean),
          isHidden, options, variants,
          productImages: productImages.filter(Boolean),
          keptProductImageUrls: originalImageUrlsRef.current.filter(url => productImages.includes(url)),
          price: productDefaultsValues.price,
          cost: productDefaultsValues.cost,
          weight: productDefaultsValues.weight,
          length: productDefaultsValues.length,
          width: productDefaultsValues.width,
          height: productDefaultsValues.height,
          stock: productDefaultsValues.stock,
          sku: productDefaultsValues.sku,
          weightUnit,
          dimensionUnit,
          dimensionsAtVariantLevel: dimensionsOnVariantTable,
        });
        if (result.error) throw new Error(result.error);
        toast.success("Product updated successfully!");
        markSaved();
        setClean();
        router.push("/admin/products");
        router.refresh();
      } else {
        const result = await createProduct({
          name, slug,
          darazId: darazId ? Number(darazId) : undefined,
          categoryId: categoryId ? Number(categoryId) : null,
          productDescription, highlights,
          tags: tags.split(",").map(t => t.trim()).filter(Boolean),
          isHidden, options, variants,
          productImages: productImages.filter(Boolean),
          price: productDefaultsValues.price,
          cost: productDefaultsValues.cost,
          weight: productDefaultsValues.weight,
          length: productDefaultsValues.length,
          width: productDefaultsValues.width,
          height: productDefaultsValues.height,
          stock: productDefaultsValues.stock,
          sku: productDefaultsValues.sku,
          weightUnit,
          dimensionUnit,
          dimensionsAtVariantLevel: dimensionsOnVariantTable,
        });
        if (result.error) throw new Error(result.error);
        toast.success("Product created successfully!");
        markSaved();
        setClean();
        router.push("/admin/products");
        router.refresh();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPricingStockFields = () => (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
      {([
        ["Price *", "price", "number", "0.01"],
        ["Cost", "cost", "number", "0.01"],
        ["Stock *", "stock", "number", undefined],
        ["SKU *", "sku", "text", undefined],
      ] as const).map(([lbl, key, type, step]) => (
        <div key={lbl} className="space-y-2">
          <Label className="text-sm">{lbl}</Label>
          <Input
            type={type}
            min={type === "text" ? undefined : "0"}
            step={step}
            required={lbl.endsWith("*")}
            value={key === "sku" ? String(productDefaults.sku ?? "") : ((productDefaults[key] as number | string | null | undefined) ?? "")}
            onChange={e => updateProductDefaultField(key, e.target.value)}
          />
        </div>
      ))}
    </div>
  );

  const renderWeightDimensionFields = () => (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {([
        ["weight", `Weight (${weightUnit})`],
        ["length", `Length (${dimensionUnit})`],
        ["width", `Width (${dimensionUnit})`],
        ["height", `Height (${dimensionUnit})`],
      ] as const).map(([key, lbl]) => (
        <div key={key} className="space-y-2">
          <Label className="text-sm">{lbl}</Label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={(productDefaults[key] as number | string | null | undefined) ?? ""}
            onChange={e => updateProductDefaultField(key, e.target.value)}
          />
        </div>
      ))}
    </div>
  );

  return (
    <Sheet open={chatOpen} onOpenChange={setChatOpen}>
    <div className="flex min-h-dvh flex-col">
      <div className={cn("transition-[padding] duration-300", railOpen && "md:pr-96")}>
      <AdminPageHeader
        title={draftDarazId ? "Edit Draft" : isEditMode ? "Edit Product" : "Add Product"}
        subtitle={
          draftDarazId
            ? "Update the draft's details — saving returns to the storefront preview."
            : isEditMode
              ? "Update this product's details, options, and variants."
              : "Create a new product with options and variants."
        }
        actions={
          <>
            {draftDarazId && (
              <>
                {listedSlug && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-success bg-success/10 border border-success/20 rounded-md px-2.5 py-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Live at <span className="font-medium">/product/{listedSlug}</span></span>
                  </span>
                )}
                {discarded && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/30 border border-border rounded-md px-2.5 py-1.5">
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Discarded — removed from pipeline</span>
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={draftBusy !== null || listedSlug !== null || discarded}
                  onClick={() => handleDraftReview("discard")}
                  className="text-destructive/80 border-destructive/20 hover:bg-destructive/5 hover:text-destructive hover:border-destructive/40"
                >
                  {draftBusy === "discard" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="mr-2 h-4 w-4" />
                  )}
                  Discard
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={draftBusy !== null || listedSlug !== null || discarded}
                  onClick={() => handleDraftReview("list")}
                >
                  {draftBusy === "list" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                  )}
                  List it
                </Button>
              </>
            )}
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "edit", label: "Edit" },
                { value: "card", label: "Card" },
                { value: "preview", label: "Storefront" },
              ]}
            />
            {!railOpen && (
              <Button type="button" variant="outline" size="sm" onClick={() => setRailOpen(true)} className="hidden md:flex">
                <MessageCircle className="mr-1.5 h-4 w-4" />
                AI Assistant
              </Button>
            )}
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="md:hidden">
                <MessageCircle className="mr-1.5 h-4 w-4" />
                AI Assistant
              </Button>
            </SheetTrigger>
          </>
        }
      />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={cn("min-w-0 flex-1", railOpen && "md:pr-96")}>
          {view === "card" ? (
            <div className="mx-auto w-full max-w-80 py-6">
              <ProductCard product={buildPreviewProduct()} preview />
            </div>
          ) : view === "preview" ? (
            <ProductClient
              product={buildPreviewProduct()}
              relatedProducts={[]}
              reviews={[]}
              reviewSummary={{ average: 0, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }}
              categories={buildPreviewCategories()}
              isLoggedIn={false}
              myReview={null}
              hasPurchased={false}
              showReviews={false}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-12 px-5 pb-10 lg:px-10">

              {/* ── Basic Info ─────────────────────────────────────────────────────── */}
              <div>
                <SectionHeading title="Basic Information" icon={Info} />
                <div className="space-y-0">
                  <Field label="Product Name" hint="Required">
                    <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Silk Evening Gown" required />
                  </Field>
                  <Field label="Slug" hint="Auto-generated if blank">
                    <Input value={slug} onChange={e => setSlug(e.target.value)} placeholder="silk-evening-gown" />
                  </Field>
                  <Field label="Category">
                    <Combobox
                      items={categoryItems(categories)}
                      value={(() => { const c = categories.find(c => String(c.id) === categoryId); return c ? categoryOptionLabel(c) : null; })()}
                      onValueChange={v => setCategoryId(v === null ? "" : String(categoryLabelToId(categories, v)))}
                    >
                      <ComboboxInput placeholder="Search categories…" className="h-10 w-full" />
                      <ComboboxContent align="start">
                        <ComboboxEmpty>No matching category</ComboboxEmpty>
                        <ComboboxList>
                          {(item) => (
                            <ComboboxItem key={item} value={item}>
                              {item}
                            </ComboboxItem>
                          )}
                        </ComboboxList>
                      </ComboboxContent>
                    </Combobox>
                  </Field>
                  <Field label="Tags" hint="Comma separated">
                    <Input value={tags} onChange={e => setTags(e.target.value)} placeholder="summer, dress, elegant" />
                  </Field>

                  <Field label="Daraz ID" hint="Optional. E.g. 123456789">
                    <div className="flex items-center gap-2">
                      <Input
                        value={darazId}
                        onChange={e => setDarazId(e.target.value)}
                        placeholder="Paste Daraz ID here"
                      />
                      {darazId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => window.open(`https://www.daraz.pk/products/-i${darazId}.html`, "_blank")}
                          title="Open in Daraz"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </Field>

                  <Field label="Full Description">
                    <Textarea value={productDescription} onChange={e => setProductDescription(e.target.value)} placeholder="Detailed description..." className="min-h-30" />
                  </Field>
                  <Field label="Highlights" hint="HTML bullet points">
                    <Textarea value={highlights} onChange={e => setHighlights(e.target.value)} placeholder="<ul><li>100% Silk</li></ul>" className="min-h-20 font-mono text-xs" />
                  </Field>
                  <Field label="Flags">
                    <div className="flex gap-8">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <Switch checked={isHidden} onCheckedChange={setIsHidden} />
                        <span className="text-sm text-foreground">Hidden</span>
                      </label>
                    </div>
                  </Field>
                </div>
              </div>

              {/* ── Product Images ──────────────────────────────────────────────── */}
              <div>
                <SectionHeading title="Product Images" icon={ImageIcon} />
                <div className="space-y-0">
                  <Field label="Images" hint="Stored at the product level and shown first. Ctrl+V an image anywhere here to upload it.">
                    <div className="space-y-3" onPaste={handlePasteImage}>
                      <div className="flex flex-wrap items-center gap-3">
                        <Input
                          value={productImages.join(", ")}
                          onChange={e => setProductImages(e.target.value.split(",").map(url => url.trim()).filter(Boolean))}
                          placeholder="Paste image URLs (comma separated)"
                          className="max-w-xl"
                        />
                        <div className="relative">
                          <Button type="button" variant="outline" className="border-border text-foreground hover:bg-muted relative overflow-hidden">
                            <Upload className="mr-2 h-4 w-4" />
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              onChange={async e => {
                                await handleProductImageUpload(e.target.files);
                                e.currentTarget.value = "";
                              }}
                            />
                          </Button>
                        </div>
                      </div>
                      {productImages.length > 0 || pendingMain.length > 0 ? (
                        <div
                          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
                          onDragOver={e => e.preventDefault()}
                          onDrop={e => {
                            e.preventDefault();
                            if (e.dataTransfer.files?.length) {
                              handleProductImageUpload(e.dataTransfer.files);
                            } else {
                              handleDropImage('main', productImages.length);
                            }
                          }}
                        >
                          {productImages.map((imageUrl, index) => (
                            <div
                              key={`${imageUrl}-${index}`}
                              className="group relative overflow-hidden rounded-lg border border-border bg-muted/20 pb-8 flex flex-col"
                              draggable
                              onDragStart={() => setDraggedItem({ type: 'main', index, url: imageUrl })}
                              onDragOver={e => e.preventDefault()}
                              onDrop={e => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (e.dataTransfer.files?.length) {
                                  handleProductImageUpload(e.dataTransfer.files);
                                } else {
                                  handleDropImage('main', index);
                                }
                              }}
                            >
                              <img src={imageUrl} alt={`Product image ${index + 1}`} className="h-28 w-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setProductImages(prev => prev.filter((_, i) => i !== index))}
                                className="absolute right-2 top-2 rounded-full bg-background/90 p-1 text-muted-foreground shadow-sm transition-colors hover:text-destructive"
                                aria-label="Remove product image"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              <div className="absolute bottom-0 left-0 right-0 p-1 bg-background/95 border-t border-border">
                                <Input
                                  value={imageUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setProductImages(prev => prev.map((img, i) => i === index ? val : img));
                                  }}
                                  className="h-6 text-[10px] px-1 font-mono rounded-lg"
                                  title="Edit or copy URL"
                                />
                              </div>
                            </div>
                          ))}
                          {pendingMain.map(p => (
                            <div
                              key={p.localUrl}
                              className="relative overflow-hidden rounded-lg border border-primary/40 bg-muted/20 pb-8 flex flex-col"
                            >
                              <img src={p.localUrl} alt="Uploading product image" className="h-28 w-full object-cover" />
                              <div className="absolute inset-0 flex items-center justify-center bg-background/50">
                                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                              </div>
                              <div className="absolute bottom-0 left-0 right-0 p-1 bg-background/95 border-t border-border flex items-center gap-1.5">
                                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                                <span className="text-[10px] font-mono text-muted-foreground">Uploading…</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          onDragOver={e => e.preventDefault()}
                          onDrop={e => {
                            e.preventDefault();
                            if (e.dataTransfer.files?.length) {
                              handleProductImageUpload(e.dataTransfer.files);
                            }
                          }}
                        >
                          <EmptyState icon={ImageIcon} message="No images yet — add a few photos so shoppers can see this product. You can also drag images here." />
                        </div>
                      )}
                    </div>
                  </Field>
                </div>
              </div>

              {/* ── Options ────────────────────────────────────────────────────────── */}
              <div>
                <SectionHeading
                  title="Options"
                  icon={Layers}
                  action={
                    <button
                      type="button"
                      onClick={() => setOptions([...options, { name: "", hasImages: false, values: [] }])}
                      className="flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add option
                    </button>
                  }
                />

                <div className="space-y-0">
                  <Field label="Option Groups" hint="Create selectable choices such as color or size" stacked>
                    <div className="space-y-5">
                      {options.length === 0 ? (
                        <EmptyState
                          icon={Layers}
                          message="No options yet — this product will use a single default variant."
                          actionLabel="Add your first option"
                          onAction={() => setOptions([...options, { name: "", hasImages: false, values: [] }])}
                        />
                      ) : (
                        options.map((opt, oi) => (
                          <div key={oi} className="space-y-4 rounded-lg border border-border/60 bg-background p-4 transition-colors hover:border-border">
                            <div className="flex flex-wrap items-center gap-4">
                              <Input
                                value={opt.name}
                                onChange={e => {
                                  const o: OptionInput[] = [...options];
                                  o[oi] = { ...o[oi], name: e.target.value };
                                  setOptions(o);
                                }}
                                placeholder="Option name (e.g. Color, Size)"
                                className="max-w-xs"
                              />
                              {optionErrors[oi].dupName && (
                                <p className="text-xs text-destructive">Another option group already uses &quot;{opt.name.trim()}&quot;</p>
                              )}
                              <label className="flex items-center gap-2 cursor-pointer shrink-0">
                                <Switch
                                  checked={opt.hasImages}
                                  onCheckedChange={checked => {
                                    const o: OptionInput[] = [...options];
                                    o[oi] = { ...o[oi], hasImages: checked };
                                    setOptions(o);
                                  }}
                                />
                                <span className="text-sm text-muted-foreground">Has Images</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => setOptions(options.filter((_, i) => i !== oi))}
                                className="ml-auto text-muted-foreground hover:text-destructive transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="space-y-2 pl-2">
                              {opt.values.map((val, vi) => (
                                <div key={vi} className="flex items-start gap-3 rounded-md border border-border/50 bg-muted/20 p-3">
                                  <div className="flex-1 space-y-2">
                                    {/colou?r/i.test(opt.name) ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <ColorNamePicker
                                          value={val.value}
                                          hex={val.hex}
                                          disabled={isMulticolorHex(val.hex)}
                                          onPick={(name, hex) =>
                                            setOptions(
                                              options.map((o, i) =>
                                                i !== oi
                                                  ? o
                                                  : { ...o, values: o.values.map((v, k) => (k === vi ? { ...v, value: name, hex } : v)) },
                                              ),
                                            )
                                          }
                                        />
                                        <Input
                                          value={val.value}
                                          onChange={e => {
                                            const o: OptionInput[] = [...options];
                                            o[oi] = {
                                              ...o[oi],
                                              values: o[oi].values.map((vv, k) => (k === vi ? { ...vv, value: e.target.value } : vv)),
                                            };
                                            setOptions(o);
                                          }}
                                          placeholder="Color name"
                                          className="h-9 max-w-xs"
                                        />
                                        <div className="flex items-center gap-1.5">
                                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                                            <Checkbox
                                              checked={isMulticolorHex(val.hex)}
                                              onCheckedChange={c => {
                                                const o: OptionInput[] = [...options];
                                                o[oi] = {
                                                  ...o[oi],
                                                  values: o[oi].values.map((vv, k) =>
                                                    k === vi
                                                      ? { ...vv, hex: c ? MULTICOLOR_HEX : "", value: vv.value || "Multicolor" }
                                                      : vv,
                                                  ),
                                                };
                                                setOptions(o);
                                              }}
                                              aria-label={val.value ? `Make ${val.value} multicolor` : "Make value multicolor"}
                                            />
                                            Multicolor
                                          </label>
                                        </div>
                                      </div>
                                    ) : (
                                      <Input
                                        value={val.value}
                                        onChange={e => {
                                          const o: OptionInput[] = [...options];
                                          const values: OptionValueInput[] = [...o[oi].values];
                                          values[vi] = { ...values[vi], value: e.target.value };
                                          o[oi] = { ...o[oi], values };
                                          setOptions(o);
                                        }}
                                        placeholder="Value (e.g. Red, XL)"
                                        className="h-9 max-w-xs"
                                      />
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const o: OptionInput[] = [...options];
                                      o[oi] = { ...o[oi], values: o[oi].values.filter((_, i) => i !== vi) };
                                      setOptions(o);
                                    }}
                                    className="text-muted-foreground hover:text-destructive transition-colors mt-2"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                              {optionErrors[oi].dupValues.length > 0 && (
                                <p className="text-xs text-destructive px-1">
                                  Duplicate values: {optionErrors[oi].dupValues.join(", ")}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-3 mt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const o: OptionInput[] = [...options];
                                    o[oi] = { ...o[oi], values: [...o[oi].values, { value: "" }] };
                                    setOptions(o);
                                  }}
                                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                                >
<Plus className="w-3 h-3" /> Add value
                              </button>
                            </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Field>
                </div>
              </div>



              {/* ── Package Dimensions & Weight ─────────────────────────────────────────────────── */}
              <div>
                <SectionHeading
                  title="Package Dimensions & Weight"
                  icon={Ruler}
                  action={
                    <div className="flex items-center gap-2">
                      <Segmented value={weightUnit} onChange={setWeightUnit} options={[{ value: "kg", label: "kg" }, { value: "g", label: "g" }]} />
                      <Segmented value={dimensionUnit} onChange={setDimensionUnit} options={[{ value: "cm", label: "cm" }, { value: "m", label: "m" }, { value: "mm", label: "mm" }, { value: "in", label: "in" }]} />
                    </div>
                  }
                />
                <div className="space-y-0">
                  {hasRealVariantCombinations && (
                    <Field label="Applies to" hint="Use the same weight and size across every variant, or set them individually">
                      <Segmented
                        value={dimensionsAtVariantLevel ? "variant" : "product"}
                        onChange={v => setDimensionsAtVariantLevel(v === "variant")}
                        options={[
                          { value: "product", label: "Same for all variants" },
                          { value: "variant", label: "Set per variant" },
                        ]}
                      />
                    </Field>
                  )}
                  <Field
                    label="Values"
                    hint={dimensionsOnVariantTable ? "Edit these per row in the Variants table below" : "Saved once for the whole product"}
                    stacked
                  >
                    {dimensionsOnVariantTable ? (
                      <p className="text-sm text-muted-foreground">Weight and dimensions are set individually for each variant in the table below.</p>
                    ) : (
                      renderWeightDimensionFields()
                    )}
                  </Field>
                </div>
              </div>

              {/* ── Variants ───────────────────────────────────────────────────────── */}
              <div>
                <SectionHeading
                  title="Variants"
                  icon={Boxes}
                  action={
                    <div className="flex items-center gap-3">
                      {hasRealVariantCombinations && (
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                          {visibleCombinations.length} variant{visibleCombinations.length !== 1 ? "s" : ""}
                        </span>
                      )}
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button type="button" variant="outline" size="sm">
                            <Settings2 className="mr-2 h-3.5 w-3.5" />
                            Bulk edit
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-2xl">
                          <DialogHeader>
                            <DialogTitle>Apply values to all visible variants</DialogTitle>
                            <DialogDescription>
                              Set common values once and push them into every visible variant row.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="grid gap-4 sm:grid-cols-2">
                            {bulkVariantFieldConfig.map(([field, label, type, step]) => (
                              <div key={field} className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                                <Label className="text-sm">{label}</Label>
                                <Input
                                  type={type}
                                  min={type === "text" ? undefined : "0"}
                                  step={step}
                                  value={field === "sku" ? (bulkVariantValues.sku ?? "") : ((bulkVariantValues[field] as number | string | null | undefined) ?? "")}
                                  onChange={e => {
                                    if (field === "sku") {
                                      setBulkVariantValues(prev => ({ ...prev, sku: e.target.value }));
                                      return;
                                    }
                                    setBulkVariantValues(prev => ({ ...prev, [field]: e.target.value === "" ? undefined : Number(e.target.value) }));
                                  }}
                                  placeholder={label}
                                />
                                <Button type="button" size="sm" className="w-full" onClick={() => handleApplyVariantFieldToAll(field)}>
                                  Apply to all
                                </Button>
                              </div>
                            ))}
                          </div>
                          <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setBulkVariantValues({})}>
                              Clear
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                  }
                />

                <div className="space-y-0">
                  <Field label="Variant Values" hint="Set defaults for single-variant products or edit each combination" stacked>
                    {shouldShowDefaultValues ? (
                      <div className="space-y-4">
                        <p className="text-sm text-muted-foreground">These values will be saved on the product itself because no variants were created.</p>
                        {renderPricingStockFields()}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {hiddenCount > 0 && visibleCombinations.length > 0 && (
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground">{hiddenCount} combination{hiddenCount !== 1 ? "s" : ""} hidden</span>
                            <button
                              type="button"
                              onClick={() => setHiddenComboKeys({})}
                              className="text-xs font-medium text-primary hover:text-primary/80"
                            >
                              Show all combinations
                            </button>
                          </div>
                        )}

                        {/* Variant filters */}
                        {hasRealVariantCombinations && combinations.length > 0 && (
                          <div className="flex flex-wrap items-end gap-2">
                            {options
                              .filter(o => o.name && o.values.some(v => v.value))
                              .map(option => {
                                const optionName = option.name!;
                                const values = Array.from(new Set(option.values.map(v => v.value).filter(Boolean)));
                                const selected = variantFilters[optionName] ?? "";
                                return (
                                  <div key={optionName} className="space-y-1.5">
                                    <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">{optionName}</Label>
                                    <select
                                      value={selected}
                                      onChange={e => setVariantFilters(prev => ({ ...prev, [optionName]: e.target.value }))}
                                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-sm ring-offset-background transition-colors placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      <option value="">All {optionName}</option>
                                      {values.map(v => (
                                        <option key={v} value={v}>
                                          {v}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              })}
                            {Object.values(variantFilters).some(Boolean) && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={clearVariantFilters}
                                className="mb-0.5 h-8 gap-1 px-2 text-xs"
                              >
                                <X className="h-3.5 w-3.5" />
                                Clear filters
                              </Button>
                            )}
                          </div>
                        )}

                        {visibleCombinations.length === 0 ? (
                          <EmptyState
                            icon={Boxes}
                            message={Object.values(variantFilters).some(Boolean) ? "No variant combinations match the filters." : "All variant combinations are hidden."}
                            actionLabel={Object.values(variantFilters).some(Boolean) ? "Clear filters" : "Show all combinations"}
                            onAction={Object.values(variantFilters).some(Boolean) ? clearVariantFilters : () => setHiddenComboKeys({})}
                          />
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-border/60">
                            <table className="w-full min-w-190 text-xs">
                              <thead>
                                <tr className="border-b border-border bg-muted/20">
                                  <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Variant</th>
                                  {variantTableFields.map(field => (
                                    <th key={field} className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                                      {variantFieldLabels[field]}
                                    </th>
                                  ))}
                                  <th className="w-10 px-3 py-2" />
                                </tr>
                              </thead>
                              <tbody>
                                {visibleCombinations.map((combo, i) => {
                                  const k = getComboKey(combo);
                                  const data = variantDataMap[k] || {};
                                  return (
                                    <tr key={i} className="border-b border-border last:border-0">
                                      <td className="px-3 py-2 font-medium text-foreground">{Object.values(combo).join(" / ")}</td>
                                      {variantTableFields.map(field => (
                                        <td key={field} className="px-3 py-2">
                                          <Input
                                            type={field === "sku" ? "text" : "number"}
                                            min={field === "sku" ? undefined : "0"}
                                            step={field === "sku" || field === "stock" ? undefined : "0.01"}
                                            required={requiredVariantFields.includes(field)}
                                            value={field === "sku" ? (data.sku ?? "") : ((data[field] as string | number | null | undefined) ?? "")}
                                            placeholder={field === "sku" ? buildVariantSku(combo, "") : undefined}
                                            onChange={e => updateVariantField(k, field, e.target.value)}
                                            className="h-7 w-20"
                                          />
                                        </td>
                                      ))}
                                      <td className="px-3 py-2">
                                        <button
                                          type="button"
                                          onClick={() => setHiddenComboKeys(prev => ({ ...prev, [k]: true }))}
                                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                                          aria-label={`Remove ${Object.values(combo).join(" / ")}`}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </Field>
                </div>
              </div>

              {/* ── Variant Images ─────────────────────────────────────────────────── */}
              {visibleImageCombos.length > 0 && (
                <div>
                  <SectionHeading title="Variant Images" icon={ImageIcon} />
                  <div className="space-y-0">
                    <Field
                      label="Images per combination"
                      hint="Each combination of the 'Has Images' option(s) gets its own image set. Toggle 'Has Images' on an option group to control which dimensions are image-specific."
                      stacked
                    >
                      <div className="grid gap-4 sm:grid-cols-2">
                        {visibleImageCombos.map(combo => {
                          const images = variantImagesMap[combo.key] ?? [];
                          const pendingCombo = pending.filter(p => p.group === combo.key);
                          return (
                            <div key={combo.key} className="rounded-lg border border-border/60 bg-background p-3 space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-sm font-medium text-foreground truncate">{combo.label}</span>
                                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground">
                                  <Upload className="h-3.5 w-3.5" />
                                  Upload images
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={async e => {
                                      await handleVariantComboImageUpload(e.target.files, combo.key);
                                      e.currentTarget.value = "";
                                    }}
                                  />
                                </label>
                              </div>
                              <Input
                                value={(variantImagesMap[combo.key] ?? []).join(", ")}
                                onChange={e => setVariantImagesMap(prev => ({
                                  ...prev,
                                  [combo.key]: e.target.value.split(",").map(u => u.trim()).filter(Boolean),
                                }))}
                                placeholder="Paste image URLs (comma separated)"
                                className="h-8 text-xs"
                              />
                              <div
                                className={`flex flex-wrap gap-2 p-1 min-h-20 rounded-md border border-dashed border-border/50 ${images.length === 0 && pendingCombo.length === 0 ? "items-center justify-center bg-muted/10" : ""}`}
                                onPaste={handlePasteVariantImage(combo.key)}
                                onDragOver={e => e.preventDefault()}
                                onDrop={e => {
                                  e.preventDefault();
                                  if (e.dataTransfer.files?.length) {
                                    handleVariantComboImageUpload(e.dataTransfer.files, combo.key);
                                  } else {
                                    handleDropImage('variant', images.length, combo.key);
                                  }
                                }}
                              >
                                {images.length === 0 && pendingCombo.length === 0 ? (
                                  <span className="text-xs text-muted-foreground">Drag, drop, or Ctrl+V an image here</span>
                                ) : (
                                  <>
                                    {images.map((url, imgIndex) => (
                                      <div
                                        key={imgIndex}
                                        className="relative w-24 overflow-hidden rounded-md border border-border/60 bg-muted/10 flex flex-col"
                                        draggable
                                        onDragStart={() => setDraggedItem({ type: 'variant', index: imgIndex, key: combo.key, url })}
                                        onDragOver={e => e.preventDefault()}
                                        onDrop={e => {
                                          e.stopPropagation();
                                          e.preventDefault();
                                          if (e.dataTransfer.files?.length) {
                                            handleVariantComboImageUpload(e.dataTransfer.files, combo.key);
                                          } else {
                                            handleDropImage('variant', imgIndex, combo.key);
                                          }
                                        }}
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={url} alt={combo.label} className="h-24 w-full object-cover" />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setVariantImagesMap(prev => ({
                                              ...prev,
                                              [combo.key]: (prev[combo.key] ?? []).filter((_, i) => i !== imgIndex),
                                            }));
                                          }}
                                          className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-background/90 text-muted-foreground hover:text-destructive shadow-sm"
                                          aria-label={`Remove image ${imgIndex + 1} from ${combo.label}`}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                        <div className="p-0.5 border-t border-border bg-background">
                                          <Input
                                            value={url}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setVariantImagesMap(prev => ({
                                                ...prev,
                                                [combo.key]: (prev[combo.key] ?? []).map((img, i) => i === imgIndex ? val : img)
                                              }));
                                            }}
                                            className="h-5 text-[9px] px-1 font-mono rounded-sm"
                                            title="Edit or copy URL"
                                          />
                                        </div>
                                      </div>
                                    ))}
                                    {pendingCombo.map(p => (
                                      <div key={p.localUrl} className="relative w-24 overflow-hidden rounded-md border border-primary/40 bg-muted/10 flex flex-col">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={p.localUrl} alt="Uploading image" className="h-24 w-full object-cover" />
                                        <div className="absolute inset-0 flex items-center justify-center bg-background/50">
                                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                                        </div>
                                        <div className="p-0.5 border-t border-border bg-background flex items-center gap-1">
                                          <Loader2 className="h-2.5 w-2.5 animate-spin text-muted-foreground" />
                                          <span className="text-[9px] font-mono text-muted-foreground truncate">Uploading…</span>
                                        </div>
                                      </div>
                                    ))}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Upload images to a specific combination ───────────────── */}
                      {visibleImageCombos.length > 1 && (
                        <div className="mt-4 rounded-lg border border-border/60 bg-muted/10 p-4 space-y-3">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Upload to a specific combination</p>
                          <p className="text-xs text-muted-foreground">
                            Use this to upload a set of images and assign them directly to a chosen combination — for example, assign one set of photos to &quot;Silver + Floral&quot; shared across all sizes.
                          </p>
                          <div className="flex flex-wrap items-center gap-3">
                            <select
                              id="image-combo-selector"
                              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              defaultValue=""
                              onChange={e => {
                                const combo = visibleImageCombos.find(c => c.key === e.target.value);
                                if (combo) {
                                  const input = document.getElementById(`specific-combo-upload-${combo.key.replace(/[^a-zA-Z0-9]/g, "_")}`) as HTMLInputElement | null;
                                  if (input) input.click();
                                  // reset select after picking
                                  setTimeout(() => { e.target.value = ""; }, 100);
                                }
                              }}
                            >
                              <option value="" disabled>Select combination…</option>
                              {visibleImageCombos.map(c => (
                                <option key={c.key} value={c.key}>{c.label}</option>
                              ))}
                            </select>
                            {/* Hidden file inputs — one per combo so onChange fires independently */}
                            {visibleImageCombos.map(c => (
                              <input
                                key={c.key}
                                id={`specific-combo-upload-${c.key.replace(/[^a-zA-Z0-9]/g, "_")}`}
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={async e => {
                                  await handleVariantComboImageUpload(e.target.files, c.key);
                                  e.currentTarget.value = "";
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </Field>
                  </div>
                </div>
              )}

              {/* ── Differentiate Shared Photos ───────────────────────────────────── */}
              {sharedTagGroups.length > 0 && (
                <div>
                  <SectionHeading
                    title="Differentiate Shared Photos"
                    icon={Tag}
                    hint="Optional. Only for photos that visibly show the difference between variants, like a circle and a square in one picture."
                  />
                  <div className="mt-4 space-y-4">
                    {sharedTagGroups.map(group => (
                      <SharedPhotoTagger key={group.sig} group={group} tags={variantTagMap} onTag={setVariantTag} />
                    ))}
                  </div>
                </div>
              )}

              {/* ── Actions ────────────────────────────────────────────────────────── */}
              <div className="flex items-center justify-end gap-4 pt-4 border-t border-border">
                {pendingCount > 0 && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5 mr-auto">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Uploading {pendingCount} image{pendingCount === 1 ? "" : "s"}…
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => router.back()}
                  disabled={isSubmitting || pendingCount > 0}
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <Button type="submit" disabled={isSubmitting || pendingCount > 0} size="sm">
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      {isEditMode ? "Save Changes" : "Save Product"}
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Desktop chat — fixed right rail, pins like the left side nav. Main has
          overflow-x-auto so `sticky` here pins to <main>, not the window; fixed
          matches how the left sidebar behaves (it's a sibling of main). */}
        <aside className={`fixed top-0 right-0 z-30 hidden h-screen w-96 shrink-0 flex-col border-l border-border bg-background ${railOpen ? "md:flex" : ""}`}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Close AI Assistant"
            className="absolute top-3 right-3 z-10"
            onClick={() => setRailOpen(false)}
          >
            <XIcon />
          </Button>
          <ProductFormChat productName={name} onSend={handleChatSend} disabled={isSubmitting} initialMessages={initialMessages} hasCloseButton />
        </aside>
      </div>
    </div>

    <SheetContent
      side="right"
      className="w-full p-0 sm:max-w-sm"
      showCloseButton
    >
      <SheetHeader className="sr-only">
        <SheetTitle>AI Assistant</SheetTitle>
        <SheetDescription>Chat with the AI to fill or edit this product.</SheetDescription>
      </SheetHeader>
      <ProductFormChat productName={name} onSend={handleChatSend} disabled={isSubmitting} initialMessages={initialMessages} hasCloseButton />
    </SheetContent>
    </Sheet>
  );
}