"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Upload, Image as ImageIcon, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type { Category, ProductVariant } from "@/lib/types";
import { createProduct, OptionInput, OptionValueInput, VariantInput, uploadImage } from "../../actions";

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

// ── Reusable section heading ────────────────────────────────────────────────

function SectionHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border mb-6">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {action}
    </div>
  );
}

// ── Field row ───────────────────────────────────────────────────────────────

type VariantRowData = Partial<{
  price: ProductVariant["price"];
  specialPrice: ProductVariant["special_price"];
  weight: ProductVariant["weight"];
  length: ProductVariant["length"];
  width: ProductVariant["width"];
  height: ProductVariant["height"];
  stock: ProductVariant["stock"];
  sku: ProductVariant["sku"];
}>;

function Field({ label, hint, children, stacked = false }: { label: string; hint?: string; children: React.ReactNode; stacked?: boolean }) {
  return (
    <div className={stacked ? "flex flex-col gap-3 py-4 border-b border-border last:border-0" : "grid grid-cols-[200px_1fr] gap-6 items-start py-4 border-b border-border last:border-0"}>
      <div className={stacked ? "w-full" : ""}>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className={stacked ? "w-full min-w-0" : ""}>{children}</div>
    </div>
  );
}

type CategoryOption = Pick<Category, "id" | "name">;

export function ProductForm({ categories }: { categories: CategoryOption[] }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState<string>("");
  const [slug, setSlug] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [mainDescription, setMainDescription] = useState<string>("");
  const [productDescription, setProductDescription] = useState<string>("");
  const [highlights, setHighlights] = useState<string>("");
  const [tags, setTags] = useState<string>("");
  const [isFeatured, setIsFeatured] = useState<boolean>(false);
  const [isNew, setIsNew] = useState<boolean>(false);
  const [options, setOptions] = useState<OptionInput[]>([]);
  const [productImages, setProductImages] = useState<string[]>([]);
  const [productDefaults, setProductDefaults] = useState<VariantRowData>({});
  const [variantDataMap, setVariantDataMap] = useState<Record<string, VariantRowData>>({});
  const [hiddenComboKeys, setHiddenComboKeys] = useState<Record<string, boolean>>({});
  const [bulkVariantValues, setBulkVariantValues] = useState<VariantRowData>({});
  const [aiPrompt, setAiPrompt] = useState<string>("");
  const [isAiDialogOpen, setIsAiDialogOpen] = useState(false);
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  const combinations = useMemo(
    () => generateCombinations(options.filter(o => o.name && o.values.some(v => v.value))),
    [options]
  );

  const hasRealVariantCombinations = combinations.length > 1 || (combinations.length === 1 && Object.keys(combinations[0]).length > 0);

  const shouldShowDefaultValues = !hasRealVariantCombinations;

  const getComboKey = (combo: Record<string, string>) => JSON.stringify(combo);
  const visibleCombinations = useMemo(() => {
    return combinations.filter(combo => !hiddenComboKeys[getComboKey(combo)]);
  }, [combinations, hiddenComboKeys]);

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

  const bulkVariantFieldConfig = [
    ["price", "Price *", "number", "0.01"],
    ["specialPrice", "Sale Price", "number", "0.01"],
    ["weight", "Weight", "number", "0.01"],
    ["length", "Length", "number", "0.01"],
    ["width", "Width", "number", "0.01"],
    ["height", "Height", "number", "0.01"],
    ["stock", "Stock *", "number", undefined],
    ["sku", "SKU *", "text", undefined],
  ] as const;

  const updateVariantField = (key: string, field: keyof VariantRowData, value: string) => {
    setVariantDataMap(prev => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? {}),
        [field]: field === "sku"
          ? value
          : field === "specialPrice"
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
        : field === "specialPrice"
          ? (value === "" ? null : Number(value))
          : value === ""
            ? undefined
            : Number(value),
    }));
  };

  const handleImageUpload = async (files: FileList | null, optionIndex: number, valueIndex: number) => {
    if (!files?.length) return;

    try {
      const uploadedUrls = await Promise.all(
        Array.from(files).map(async file => {
          const formData = new FormData();
          formData.append("file", file);
          const result = await uploadImage(formData);
          if (result.error) throw new Error(result.error);
          if (!result.url) throw new Error("Upload failed");
          return result.url;
        })
      );

      const o = [...options];
      o[optionIndex].values[valueIndex].imageUrls = [
        ...(o[optionIndex].values[valueIndex].imageUrls ?? []),
        ...uploadedUrls,
      ];
      setOptions(o);
      toast.success("Images uploaded successfully");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to upload images";
      toast.error(message);
    }
  };

  const handleProductImageUpload = async (files: FileList | null) => {
    if (!files?.length) return;

    try {
      const uploadedUrls = await Promise.all(
        Array.from(files).map(async file => {
          const formData = new FormData();
          formData.append("file", file);
          const result = await uploadImage(formData);
          if (result.error) throw new Error(result.error);
          if (!result.url) throw new Error("Upload failed");
          return result.url;
        })
      );

      setProductImages(prev => Array.from(new Set([...prev, ...uploadedUrls])));
      toast.success("Product images uploaded successfully");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to upload product images";
      toast.error(message);
    }
  };

  const applyGeneratedProductData = (payload: {
    name?: string;
    slug?: string;
    category?: string;
    mainDescription?: string;
    productDescription?: string;
    highlights?: string[] | string;
    tags?: string[];
    isFeatured?: boolean;
    isNew?: boolean;
    productImages?: string[];
    productDefaults?: VariantRowData;
    options?: OptionInput[];
    variants?: Array<{
      optionValues?: Record<string, string>;
      price?: number | null;
      specialPrice?: number | null;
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
    setMainDescription(payload.mainDescription ?? "");
    setProductDescription(payload.productDescription ?? "");
    setHighlights(Array.isArray(payload.highlights) ? payload.highlights.join("\n") : (payload.highlights ?? ""));
    setTags((payload.tags ?? []).join(", "));
    setIsFeatured(Boolean(payload.isFeatured));
    setIsNew(Boolean(payload.isNew));
    setProductImages(payload.productImages ?? []);
    setProductDefaults(payload.productDefaults ?? {});

    const normalizedOptions = (payload.options ?? []).map(option => ({
      ...option,
      hasImages: Boolean(option.hasImages),
      values: (option.values ?? []).map(value => ({
        ...value,
        imageUrls: value.imageUrls ?? [],
      })),
    }));

    setOptions(normalizedOptions);

    const nextVariantDataMap: Record<string, VariantRowData> = {};
    (payload.variants ?? []).forEach(variant => {
      const comboKey = getComboKey(variant.optionValues ?? {});
      nextVariantDataMap[comboKey] = {
        price: variant.price ?? undefined,
        specialPrice: variant.specialPrice ?? undefined,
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
    setAiPrompt("");
    setIsAiDialogOpen(false);
    toast.success("Product form filled from AI suggestion");
  };

  const handleAiFill = async () => {
    if (!aiPrompt.trim()) return;

    setIsAiGenerating(true);
    try {
      const response = await fetch("/api/admin/ai-product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt, categories: categories.map(c => c.name) }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate product details");
      applyGeneratedProductData(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate product details";
      toast.error(message);
    } finally {
      setIsAiGenerating(false);
    }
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

        const parsedValue = field === "specialPrice"
          ? Number(fieldValue)
          : Number(fieldValue);

        next[key] = {
          ...current,
          [field]: parsedValue,
        } as VariantRowData;
      });
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (!name) throw new Error("Product name is required");

      const productDefaultsValues = {
        price: Number(productDefaults.price) || 0,
        specialPrice: productDefaults.specialPrice ? Number(productDefaults.specialPrice) : null,
        weight: productDefaults.weight == null ? null : Number(productDefaults.weight),
        length: productDefaults.length == null ? null : Number(productDefaults.length),
        width: productDefaults.width == null ? null : Number(productDefaults.width),
        height: productDefaults.height == null ? null : Number(productDefaults.height),
        stock: Number(productDefaults.stock) || 0,
        sku: String(productDefaults.sku ?? ""),
      };

      const variants: VariantInput[] = visibleCombinations.map(combo => {
        const key = getComboKey(combo);
        const data = variantDataMap[key] || {};
        return {
          optionValues: combo,
          price: data.price ?? productDefaultsValues.price,
          specialPrice: data.specialPrice ?? productDefaultsValues.specialPrice,
          weight: data.weight ?? productDefaultsValues.weight,
          length: data.length ?? productDefaultsValues.length,
          width: data.width ?? productDefaultsValues.width,
          height: data.height ?? productDefaultsValues.height,
          stock: data.stock ?? productDefaultsValues.stock,
          sku: String(data.sku ?? productDefaultsValues.sku),
        };
      });

      const result = await createProduct({
        name, slug,
        categoryId: categoryId ? Number(categoryId) : null,
        mainDescription, productDescription, highlights,
        tags: tags.split(",").map(t => t.trim()).filter(Boolean),
        isFeatured, isNew, options, variants,
        productImages: productImages.filter(Boolean),
        price: productDefaultsValues.price,
        specialPrice: productDefaultsValues.specialPrice,
        weight: productDefaultsValues.weight,
        length: productDefaultsValues.length,
        width: productDefaultsValues.width,
        height: productDefaultsValues.height,
        stock: productDefaultsValues.stock,
        sku: productDefaultsValues.sku,
      });
      if (result.error) throw new Error(result.error);
      toast.success("Product created successfully!");
      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderDefaultVariantFields = () => (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
      {([
        ["Price *", "price", "number", "0.01"],
        ["Special Price", "specialPrice", "number", "0.01"],
        ["Weight", "weight", "number", "0.01"],
        ["Length", "length", "number", "0.01"],
        ["Width", "width", "number", "0.01"],
        ["Height", "height", "number", "0.01"],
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

  return (
    <form onSubmit={handleSubmit} className="space-y-12">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-1">Add Product</h1>
          <p className="text-muted-foreground text-sm">Create a new product with options and variants.</p>
        </div>
        <Dialog open={isAiDialogOpen} onOpenChange={setIsAiDialogOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm" disabled={isAiGenerating}>
              {isAiGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              AI Fill
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Describe the product</DialogTitle>
              <DialogDescription>
                Tell Gemini what the product is, what options it has, and the variant details. The form will be populated for you.
              </DialogDescription>
            </DialogHeader>
            <Textarea
              value={aiPrompt}
              onChange={e => setAiPrompt(e.target.value)}
              placeholder="Example: A premium silk evening gown for women with color and size options, 3 color variants, price range $120–$180, features, and product images..."
              className="min-h-36"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAiDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={handleAiFill} disabled={isAiGenerating || !aiPrompt.trim()}>
                {isAiGenerating ? "Generating..." : "Generate form"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* ── Basic Info ─────────────────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Basic Information" />
        <div className="space-y-0">
          <Field label="Product Name" hint="Required">
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Silk Evening Gown" required />
          </Field>
          <Field label="Slug" hint="Auto-generated if blank">
            <Input value={slug} onChange={e => setSlug(e.target.value)} placeholder="silk-evening-gown" />
          </Field>
          <Field label="Category">
            <select
              value={categoryId}
              onChange={e => setCategoryId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select Category</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Tags" hint="Comma separated">
            <Input value={tags} onChange={e => setTags(e.target.value)} placeholder="summer, dress, elegant" />
          </Field>
          <Field label="Short Description" hint="For product cards">
            <Input value={mainDescription} onChange={e => setMainDescription(e.target.value)} placeholder="Brief description..." />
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
                <Switch checked={isFeatured} onCheckedChange={setIsFeatured} />
                <span className="text-sm text-foreground">Featured</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch checked={isNew} onCheckedChange={setIsNew} />
                <span className="text-sm text-foreground">New Arrival</span>
              </label>
            </div>
          </Field>
        </div>
      </div>

      {/* ── Product Images ──────────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Product Images" />
        <div className="space-y-0">
          <Field label="Images" hint="Stored at the product level and shown first">
            <div className="space-y-3">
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
              {productImages.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {productImages.map((imageUrl, index) => (
                    <div key={`${imageUrl}-${index}`} className="group relative overflow-hidden rounded-lg border border-border bg-muted/20">
                      <img src={imageUrl} alt={`Product image ${index + 1}`} className="h-28 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setProductImages(prev => prev.filter((_, i) => i !== index))}
                        className="absolute right-2 top-2 rounded-full bg-background/90 p-1 text-muted-foreground shadow-sm transition-colors hover:text-destructive"
                        aria-label="Remove product image"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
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
                <p className="text-sm text-muted-foreground">No options — the product will use a single default variant.</p>
              ) : (
                options.map((opt, oi) => (
                  <div key={oi} className="space-y-4 rounded-lg border border-border/60 bg-background p-4">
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
                            {opt.hasImages && (
                              <div className="space-y-2 rounded-md border border-border/60 bg-background p-3">
                                <div className="flex items-center gap-2">
                                  <ImageIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Image sources</span>
                                </div>
                                <Input
                                  value={val.imageUrls.join(", ")}
                                  onChange={e => {
                                    const o: OptionInput[] = [...options];
                                    const values: OptionValueInput[] = [...o[oi].values];
                                    values[vi] = { ...values[vi], imageUrls: e.target.value.split(",").map(s => s.trim()).filter(Boolean) };
                                    o[oi] = { ...o[oi], values };
                                    setOptions(o);
                                  }}
                                  placeholder="Paste image URLs (comma separated)"
                                  className="h-8 text-xs"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground">
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    Upload images
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={async e => {
                                        await handleImageUpload(e.target.files, oi, vi);
                                        e.currentTarget.value = "";
                                      }}
                                    />
                                  </label>
                                  <span className="text-[11px] text-muted-foreground">Paste links or upload local images.</span>
                                </div>
                              </div>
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
                      <button
                        type="button"
                        onClick={() => {
                          const o: OptionInput[] = [...options];
                          o[oi] = { ...o[oi], values: [...o[oi].values, { value: "", imageUrls: [] }] };
                          setOptions(o);
                        }}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mt-1"
                      >
                        <Plus className="w-3 h-3" /> Add value
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Field>
        </div>
      </div>

      {/* ── Variants ───────────────────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Variants"
          action={
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm">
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
          }
        />

        <div className="space-y-0">
          <Field label="Variant Values" hint="Set defaults for single-variant products or edit each combination" stacked>
            {shouldShowDefaultValues ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">These values will be saved on the product itself because no variants were created.</p>
                {renderDefaultVariantFields()}
              </div>
            ) : (
              <div className="space-y-4">
                {Object.values(hiddenComboKeys).filter(Boolean).length > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setHiddenComboKeys({})}
                      className="text-xs font-medium text-primary hover:text-primary/80"
                    >
                      Show all combinations
                    </button>
                  </div>
                )}

                <div className="overflow-x-auto rounded-lg border border-border/60">
                  <table className="w-full min-w-190 text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/20">
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Variant</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Price *</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Sale Price</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Weight</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Length</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Width</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Height</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Stock *</th>
                        <th className="text-left px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">SKU *</th>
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
                            {(["price", "specialPrice", "weight", "length", "width", "height", "stock", "sku"] as const).map(field => (
                              <td key={field} className="px-3 py-2">
                                <Input
                                  type={field === "sku" ? "text" : "number"}
                                  min={field === "sku" ? undefined : "0"}
                                  step={field === "price" || field === "specialPrice" || field === "weight" || field === "length" || field === "width" || field === "height" ? "0.01" : undefined}
                                  required={field !== "specialPrice" && field !== "weight" && field !== "length" && field !== "width" && field !== "height"}
                                  value={field === "sku" ? (data.sku ?? getAutoGeneratedSku(combo)) : ((data[field] as string | number | null | undefined) ?? "")}
                                  onChange={e => updateVariantField(k, field, e.target.value)}
                                  readOnly={field === "sku"}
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
              </div>
            )}
          </Field>
        </div>
      </div>

      {/* ── Actions ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-end gap-4 pt-4 border-t border-border">
        <button
          type="button"
          onClick={() => router.back()}
          disabled={isSubmitting}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Cancel
        </button>
        <Button type="submit" disabled={isSubmitting} size="sm">
          {isSubmitting ? "Saving…" : "Save Product"}
        </Button>
      </div>
    </form>
  );
}
