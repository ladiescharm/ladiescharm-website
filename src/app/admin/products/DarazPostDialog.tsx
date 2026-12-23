"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Send, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import type { DarazCategoryAttribute } from "@/lib/daraz";
import { getDarazCategories, getDarazPostAttributes, getDarazPostDraft, postToDaraz } from "./actions";

type DraftVariant = {
  sellerSku: string;
  price: number;
  specialPrice: number | null;
  stock: number;
  options: Record<string, string>;
  images: string[];
};
type EditableSku = {
  sellerSku: string;
  price: number;
  specialPrice: number | null;
  stock: number;
  /** Free-text options fallback when no schema is loaded (legacy mode). */
  optionsLabel: string;
  /** Sale-prop values per SKU, keyed by Daraz attribute name. */
  vars: Record<string, string>;
  image?: string;
};
type Draft = {
  product: { id: number; name: string; slug: string };
  linkedDarazCategory: { id: number; name: string } | null;
  categoryId: number | null;
  images: string[];
  variants: DraftVariant[];
  packageDims: { weight: number | null; weightUnit: string; length: number | null; width: number | null; height: number | null; dimensionUnit: string } | null;
  sellerSku: string;
  attributes: Record<string, string>;
};

/** Category + attributes + SKU review before publishing a store product as a
 * new Daraz listing via /product/create. */
type DarazCategory = { id: number; label: string };

const NO_VALUE = "— select —";

/** Mandatory attribute names that live on the <Sku>, not in <Attributes>. */
const SKU_LEVEL = new Set([
  "SellerSku",
  "quantity",
  "price",
  "special_price",
  "package_content",
  "package_weight",
  "package_length",
  "package_width",
  "package_height",
  "__images__",
]);

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "for", "with", "in", "on", "to", "by", "at", "from",
  "ladies", "ladiescharm", "women", "womens", "girls", "new", "latest", "premium",
  "fashion", "style", "stylish", "trendy", "hot", "sale", "special", "charm", "collection",
  "set", "combo", "pack", "packing", "quantity", "size", "free", "delivery", "pakistan",
  "handmade", "simple", "multi", "multiple", "colored", "colour", "color", "design", "beautiful",
]);

const attrOptions = (attr: DarazCategoryAttribute): string[] =>
  (attr.options ?? []).map((o) => o.name ?? o.label ?? "").filter(Boolean);

/** Extract meaningful keywords from a product name. */
function extractKeywords(name: string): string[] {
  return [...new Set(
    name.toLowerCase().split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
  )];
}

/** Rank categories by how many product keywords match the category label. */
function rankCategories(categories: DarazCategory[], productName: string): { cat: DarazCategory; hits: number }[] {
  const kws = extractKeywords(productName);
  if (kws.length === 0) return [];
  return categories
    .map((cat) => {
      const labelTokens = cat.label.toLowerCase().split(/[\s>&,'("-]+/).filter(Boolean);
      const hits = kws.filter((kw) => labelTokens.some((tok) => tok === kw || tok.startsWith(kw) || tok.includes(kw))).length;
      return { cat, hits };
    })
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.cat.label.split(">").length - b.cat.label.split(">").length);
}

/** Best-effort initial value for a sale prop, from the imported options map. */
function guessVariantValues(
  options: Record<string, string>,
  saleProps: DarazCategoryAttribute[]
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const prop of saleProps) {
    const allowed = new Set(attrOptions(prop));
    const direct = options[prop.name] ?? options[prop.label];
    if (direct && allowed.has(direct)) {
      out[prop.name] = direct;
      continue;
    }
    out[prop.name] = Object.values(options).find((v) => allowed.has(v)) ?? "";
  }
  return out;
}

const isSelectInput = (attr: DarazCategoryAttribute) =>
  ["singleSelect", "enumInput", "multiSelect", "multiEnumInput"].includes(attr.input_type);

export function DarazPostDialog({
  productId,
  productName,
  open,
  onOpenChange,
}: {
  productId: number;
  productName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<DarazCategory[]>([]);
  const [categoryId, setCategoryId] = useState(0);
  const [schema, setSchema] = useState<DarazCategoryAttribute[] | null>(null);
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  const [variants, setVariants] = useState<EditableSku[]>([]);
  const [draftOptions, setDraftOptions] = useState<Record<string, string>[]>([]);
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState(false);
  const loading = !draft && !failed;
  const saleProps = (schema ?? []).filter((a) => a.is_sale_prop === 1);

  /** Common category attributes filled from the product's existing fields. */
  const commonDefaults = (): Record<string, string> => {
    const base = draft?.attributes ?? {};
    return {
      name_en: base.name ?? "",
      short_description_en: base.short_description ?? "",
      description_en: base.description ?? "",
      Hazmat: "None",
      product_warranty: base.warranty ?? "No Warranty",
      product_warranty_en: base.warranty ?? "No Warranty",
      express_delivery: "Lahore",
      delivery_option_standard: "Yes",
      delivery_option_express: "No",
      delivery_option_economy: "No",
      tax_class: "default",
    };
  };

  const suggestions = useMemo(
    () => (categories.length > 0 && productName ? rankCategories(categories, productName).slice(0, 8) : []),
    [categories, productName],
  );

  const fetchSchema = (catId: number, baseOptions: Record<string, string>[]) => {
    const id = Number(catId);
    if (!Number.isFinite(id) || id <= 0) {
      setSchema(null);
      return;
    }
    getDarazPostAttributes(id).then((res) => {
      if ("error" in res) {
        toast.error(res.error);
        setSchema(null);
        return;
      }
      const attrs = res.attributes;
      const salePropNames = new Set(attrs.filter((a) => a.is_sale_prop === 1).map((a) => a.name));
      setSchema(attrs);
      setAttributes((prev) => {
        const next: Record<string, string> = {};
        for (const [k, value] of Object.entries(prev)) {
          if (salePropNames.has(k) || SKU_LEVEL.has(k) || !attrs.some((a) => a.name === k)) continue;
          next[k] = value;
        }
        for (const a of attrs) {
          if (a.is_sale_prop === 1 || SKU_LEVEL.has(a.name) || a.input_type === "img") continue;
          if (next[a.name] === undefined) next[a.name] = commonDefaults()[a.name] ?? "";
        }
        return next;
      });
      const saleProps = attrs.filter((a) => a.is_sale_prop === 1);
      setVariants((prev) =>
        prev.map((v, idx) => ({ ...v, vars: guessVariantValues(baseOptions[idx] ?? {}, saleProps) }))
      );
    });
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([getDarazPostDraft(productId), getDarazCategories()]).then(async ([d, cats]) => {
      if (cancelled) return;
      if ("error" in d) {
        setFailed(true);
        toast.error(d.error);
        return;
      }
      if ("error" in cats) {
        toast.error(cats.error);
      } else {
        setCategories(cats.categories);
        if (d.categoryId && !cats.categories.some((c) => c.id === d.categoryId) && d.linkedDarazCategory) {
          cats.categories.push({ id: d.linkedDarazCategory.id, label: d.linkedDarazCategory.name } as DarazCategory);
        }
      }
      setDraft(d);
      setCategoryId(d.categoryId ?? 0);
      setAttributes(d.attributes);
      setDraftOptions(d.variants.map((v) => v.options));
      setVariants(
        d.variants.map((v) => ({
          sellerSku: v.sellerSku,
          price: v.price,
          specialPrice: v.specialPrice,
          stock: v.stock,
          optionsLabel: Object.entries(v.options).map(([name, value]) => `${name}:${value}`).filter(Boolean).join("/") || "",
          vars: {},
          image: v.images[0],
        }))
      );
      if (d.categoryId) {
        fetchSchema(Number(d.categoryId), d.variants.map((v) => v.options));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, productId]);

  const setAttr = (key: string, value: string) => setAttributes((prev) => ({ ...prev, [key]: value }));
  const setAttrKey = (oldKey: string, newKey: string) => {
    if (!newKey) return;
    setAttributes((prev) => {
      const value = prev[oldKey];
      const { [oldKey]: _removed, ...rest } = prev;
      return { ...rest, [newKey]: value };
    });
  };
  const setSku = (i: number, patch: Partial<EditableSku>) => {
    setVariants((prev) => prev.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));
  };

  const handlePost = async () => {
    if (posting) return;
    const catId = Number(categoryId);
    if (!Number.isFinite(catId) || catId <= 0) {
      toast.error("Enter the Daraz category id.");
      return;
    }
    if (variants.some((v) => !Number.isFinite(v.price) || v.price <= 0)) {
      toast.error("Every SKU needs a price above zero.");
      return;
    }
    setPosting(true);
    try {
      const result = await postToDaraz(productId, {
        categoryId: catId,
        sellerSku: draft?.sellerSku ?? "",
        attributes,
        skus: variants.map((v) => ({
          sellerSku: v.sellerSku,
          price: v.price,
          specialPrice: v.specialPrice,
          stock: v.stock,
          options: schema
            ? Object.entries(v.vars)
                .filter(([, value]) => value && value !== NO_VALUE)
                .map(([name, value]) => `${name}:${value}`)
                .join("/")
            : v.optionsLabel,
          image: v.image,
        })),
        images: draft?.images ?? [],
        packageDims: draft?.packageDims ?? undefined,
      });
      if (result?.error) throw new Error(result.error);
      const posted = result?.darazItemId ? `Posted to Daraz — item ${result.darazItemId}` : "Posted to Daraz";
      toast.success(result?.collapsed ? `${posted} (${variants.length} SKUs merged — category lacks those size/variant options)` : posted);
      if (result?.saveError) toast.warning(`Listing created, but daraz_id couldn't be saved: ${result.saveError}`);
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create Daraz listing");
    } finally {
      setPosting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Post &quot;{productName}&quot; to Daraz</DialogTitle>
          <DialogDescription>
            Creates a new listing on your Daraz shop via /product/create. Review category, attributes and SKUs before posting.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="grid place-items-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[60dvh] space-y-5 overflow-y-auto pr-1">
            <section className="space-y-1.5">
              <Label htmlFor="daraz-category">Daraz Category</Label>
              {draft?.linkedDarazCategory && (
                <p className="text-xs text-muted-foreground">
                  From linked listing <span className="font-medium text-foreground">{draft.linkedDarazCategory.name}</span> (#{draft.linkedDarazCategory.id})
                </p>
              )}
              <Combobox
                items={categories.map((c) => c.label)}
                value={categories.find((c) => c.id === categoryId)?.label ?? null}
                onValueChange={(v) => {
                  const id = v === null ? 0 : categories.find((c) => c.label === v)?.id ?? 0;
                  setCategoryId(id);
                  fetchSchema(id, draftOptions);
                }}
                itemToStringLabel={(v) => v}
                itemToStringValue={(v) => v}
              >
                <ComboboxInput id="daraz-category" placeholder="Search Daraz category…" className="mt-1.5 h-10 w-full" />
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

              {suggestions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    <Tags className="h-3 w-3" /> Suggested by title keywords
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map(({ cat, hits }) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCategoryId(cat.id);
                          fetchSchema(cat.id, draftOptions);
                        }}
                        title={`${hits} matching keyword${hits === 1 ? "" : "s"}`}
                        className={`rounded-full border px-2.5 py-0.5 text-left text-[11px] transition-colors hover:border-primary hover:bg-primary/10 ${
                          cat.id === categoryId ? "border-primary bg-primary/10 font-medium" : "border-border"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold text-muted-foreground">Attributes ({Object.keys(attributes).length})</h4>
              {schema && (
                <p className="text-[11px] text-muted-foreground">
                  Fields from the category schema. Select/option values come from your category.
                </p>
              )}
              <div className="space-y-1.5">
                {Object.entries(attributes).map(([key, value]) => {
                  const attr = schema?.find((a) => a.name === key);
                  if (attr && isSelectInput(attr) && !attr.input_type.startsWith("multi")) {
                    return (
                      <div key={key} className="grid grid-cols-[170px_1fr] items-center gap-2">
                        <span className="truncate text-xs text-muted-foreground" title={key}>
                          {attr.label || key}
                        </span>
                        <Combobox
                          items={[NO_VALUE, ...attrOptions(attr)]}
                          value={value || NO_VALUE}
                          onValueChange={(val) => setAttr(key, val === null || val === NO_VALUE ? "" : val)}
                        >
                          <ComboboxInput className="h-9 w-full" />
                          <ComboboxContent align="start">
                            <ComboboxEmpty>No match</ComboboxEmpty>
                            <ComboboxList>
                              {(item) => (
                                <ComboboxItem key={item} value={item}>
                                  {item}
                                </ComboboxItem>
                              )}
                            </ComboboxList>
                          </ComboboxContent>
                        </Combobox>
                      </div>
                    );
                  }
                  return key === "" ? (
                    <div key={key} className="grid grid-cols-[150px_1fr] items-center gap-2">
                      <Input value={key} onChange={(e) => setAttrKey(key, e.target.value)} placeholder="fixed attribute name" />
                      <Input value={value} onChange={(e) => setAttr(key, e.target.value)} placeholder="value" />
                    </div>
                  ) : (
                    <div key={key} className="grid grid-cols-[170px_1fr] items-center gap-2">
                      <span className="truncate text-xs text-muted-foreground" title={`${attr?.label || key} (${key})`}>
                        {attr?.label || key}
                      </span>
                      <Input
                        value={value}
                        onChange={(e) => setAttr(key, e.target.value)}
                        placeholder={attr?.input_type.startsWith("multi") ? "comma separated" : undefined}
                      />
                    </div>
                  );
                })}
              </div>
              {!schema && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  onClick={() => setAttributes((prev) => ({ ...prev, "": "" }))}
                >
                  <Plus className="h-3 w-3" /> Add attribute
                </button>
              )}
            </section>

            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold text-muted-foreground">SKUs ({variants.length})</h4>
              {schema && saleProps.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Pick a value for each {saleProps.map((p) => p.label).join(", ")} per SKU so the variants are kept separate.
                </p>
              )}
              <div className="space-y-2">
                {variants.map((v, i) => (
                  <div key={i} className="space-y-2 rounded-lg border p-3">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      SKU {i + 1}
                      {v.sellerSku ? ` · ${v.sellerSku}` : ""}
                    </div>
                    {schema && saleProps.length > 0 ? (
                      <div
                        className="grid gap-2"
                        style={{ gridTemplateColumns: `repeat(${saleProps.length}, minmax(0, 1fr))` }}
                      >
                        {saleProps.map((prop) => (
                          <div key={prop.name} className="space-y-0.5">
                            <Label className="text-[10px] text-muted-foreground">{prop.label}</Label>
                            <Combobox
                              items={[NO_VALUE, ...attrOptions(prop)]}
                              value={v.vars[prop.name] || NO_VALUE}
                              onValueChange={(val) =>
                                setSku(i, {
                                  vars: { ...v.vars, [prop.name]: val === null || val === NO_VALUE ? "" : val },
                                })
                              }
                            >
                              <ComboboxInput className="h-8 w-full" />
                              <ComboboxContent align="start">
                                <ComboboxEmpty>No match</ComboboxEmpty>
                                <ComboboxList>
                                  {(item) => (
                                    <ComboboxItem key={item} value={item}>
                                      {item}
                                    </ComboboxItem>
                                  )}
                                </ComboboxList>
                              </ComboboxContent>
                            </Combobox>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Input
                        value={v.optionsLabel}
                        onChange={(e) => setSku(i, { optionsLabel: e.target.value })}
                        placeholder="Options"
                      />
                    )}
                    <div className="grid grid-cols-[1fr_120px_90px_70px_150px] items-center gap-2">
                      <Input value={v.sellerSku} onChange={(e) => setSku(i, { sellerSku: e.target.value })} placeholder="Seller SKU" />
                      <Input type="number" value={v.price} onChange={(e) => setSku(i, { price: Number(e.target.value) })} placeholder="Price" />
                      <Input type="number" value={v.stock} onChange={(e) => setSku(i, { stock: Number(e.target.value) })} placeholder="Stock" />
                      <Input value={v.image ?? ""} onChange={(e) => setSku(i, { image: e.target.value })} placeholder="Image URL" />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold text-muted-foreground">Details</h4>
              <div className="text-xs text-muted-foreground">
                {draft?.packageDims ? (
                  <p>
                    Package: {draft.packageDims.weight ?? "?"} {draft.packageDims.weightUnit} × {draft.packageDims.length ?? "?"}×{draft.packageDims.width ?? "?"}×{draft.packageDims.height ?? "?"} {draft.packageDims.dimensionUnit} · {draft.images.length} image(s)
                  </p>
                ) : (
                  <p>{draft?.images.length ?? 0} image(s)</p>
                )}
                <p className="mt-1">Images and package size come from the product. Prices must exceed zero.</p>
              </div>
            </section>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={posting || loading}>
            Cancel
          </Button>
          <Button onClick={handlePost} disabled={posting || loading}>
            {posting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {posting ? "Posting…" : "Post to Daraz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}