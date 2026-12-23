"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Images,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ProductImage } from "@/components/ui/ProductImage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Field, SectionHeading } from "@/components/ui/admin-form";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import {
  DEFAULT_HERO_SLIDES,
  type HeroSlideConfig,
} from "@/lib/hero-slides";
import {
  setHeroSlidesConfig,
  type HeroProductOption,
} from "../actions";

function createEmptySlide(
  index: number,
  defaultSlug: string
): HeroSlideConfig {
  return {
    id: `custom-${Date.now()}-${index}`,
    eyebrow: "New Collection",
    headingLine1: "Featured Jewelry",
    headingLine2: "Handpicked for You",
    ctaLabel: "Shop Now",
    ctaHref: "/shop",
    mainProductSlug: defaultSlug,
    mainImageIndex: 0,
    detailProductSlug: defaultSlug,
    detailImageIndex: 0,
    enabled: true,
    kind: "standard",
  };
}

export function HeroSlidesSettingsClient({
  initialSlides,
  products,
}: {
  initialSlides: HeroSlideConfig[];
  products: HeroProductOption[];
}) {
  const [slides, setSlides] = useState<HeroSlideConfig[]>(initialSlides);
  const [baseline, setBaseline] = useState<HeroSlideConfig[]>(initialSlides);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(slides) !== JSON.stringify(baseline),
    [slides, baseline]
  );
  const { setClean } = useUnsavedChangesGuard(isDirty);

  const productsBySlug = useMemo(() => {
    const map = new Map<string, HeroProductOption>();
    for (const p of products) {
      const slug = p.slug.trim();
      if (!slug) continue;
      const existing = map.get(slug);
      if (!existing || p.images.length > existing.images.length) {
        map.set(slug, { ...p, slug });
      }
    }
    return map;
  }, [products]);

  const uniqueProducts = useMemo(
    () => Array.from(productsBySlug.values()),
    [productsBySlug]
  );

  const fallbackSlug =
    uniqueProducts[0]?.slug ?? DEFAULT_HERO_SLIDES[2]?.mainProductSlug ?? "";

  function updateSlide(id: string, patch: Partial<HeroSlideConfig>) {
    setSlides((prev) =>
      prev.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide))
    );
  }

  function moveSlide(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function handleAddSlide() {
    setSlides((prev) => [...prev, createEmptySlide(prev.length + 1, fallbackSlug)]);
  }

  function handleDeleteSlide(id: string) {
    setSlides((prev) => prev.filter((slide) => slide.id !== id));
  }

  function handleResetDefaults() {
    setSlides(DEFAULT_HERO_SLIDES);
    toast.info("Restored default hero slides — click Save Changes to apply.");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (slides.length === 0) {
      toast.error("Keep at least one hero slide before saving.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await setHeroSlidesConfig(slides);
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      if ("slides" in res && res.slides) {
        setSlides(res.slides);
        setBaseline(res.slides);
      } else {
        setBaseline(slides);
      }
      setClean();
      toast.success("Hero slides saved and published to the homepage.");
    } catch {
      toast.error("Failed to save hero slides.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div>
        <SectionHeading
          title="Homepage Hero Carousel"
          icon={Images}
          hint="Control slide order, headlines, CTAs, and product photography shown in the storefront hero."
        />

        <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-b border-border">
          <p className="text-xs text-muted-foreground">
            {slides.filter((s) => s.enabled).length} of {slides.length} slides enabled
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetDefaults}
              className="gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddSlide}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Slide
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {slides.map((slide, idx) => {
          const mainProduct = productsBySlug.get(slide.mainProductSlug);
          const detailProduct = productsBySlug.get(slide.detailProductSlug);
          const mainImages = mainProduct?.images ?? [];
          const detailImages = detailProduct?.images ?? [];
          const isSpecial =
            slide.kind === "store_sale" || slide.kind === "signup";

          return (
            <section
              key={slide.id}
              className={`rounded-2xl border p-5 space-y-5 transition-colors ${
                slide.enabled
                  ? "border-border bg-card"
                  : "border-border/60 bg-muted/20 opacity-80"
              }`}
            >
              {/* Slide Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary/10 px-2 font-mono text-xs font-semibold text-primary">
                    #{idx + 1}
                  </span>
                  <h3 className="text-sm font-semibold text-foreground">
                    {slide.headingLine1 || slide.eyebrow || slide.id}
                    {slide.headingLine2 ? ` — ${slide.headingLine2}` : ""}
                  </h3>
                  {slide.kind === "store_sale" && (
                    <Badge variant="secondary" className="gap-1 text-[11px]">
                      <Sparkles className="h-3 w-3 text-primary" />
                      Store Sale Slot
                    </Badge>
                  )}
                  {slide.kind === "signup" && (
                    <Badge variant="secondary" className="text-[11px]">
                      Guest Welcome Slot
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      onClick={() => moveSlide(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move slide ${idx + 1} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      onClick={() => moveSlide(idx, 1)}
                      disabled={idx === slides.length - 1}
                      aria-label={`Move slide ${idx + 1} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Switch
                      checked={slide.enabled}
                      onCheckedChange={(checked) =>
                        updateSlide(slide.id, { enabled: checked })
                      }
                      aria-label={`Enable slide ${idx + 1}`}
                    />
                    <span className="text-xs text-muted-foreground w-11">
                      {slide.enabled ? "Shown" : "Hidden"}
                    </span>
                  </div>

                  {!isSpecial && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleDeleteSlide(slide.id)}
                      disabled={slides.length <= 1}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Delete slide ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {slide.kind === "store_sale" && (
                <p className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                  When an active store-wide sale is live, the hero automatically replaces the heading, badge, and countdown with the live promotion while keeping the product photos you pick below.
                </p>
              )}

              {slide.kind === "signup" && (
                <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Only displayed to visitors who are not signed in yet.
                </p>
              )}

              {/* Copy & CTA */}
              <div className="divide-y divide-border/60">
                <Field label="Eyebrow & Headlines">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      value={slide.eyebrow}
                      onChange={(e) =>
                        updateSlide(slide.id, { eyebrow: e.target.value })
                      }
                      placeholder="Eyebrow (e.g. Finest Jewelry)"
                    />
                    <Input
                      value={slide.headingLine1}
                      onChange={(e) =>
                        updateSlide(slide.id, { headingLine1: e.target.value })
                      }
                      placeholder="Heading line 1"
                    />
                    <Input
                      value={slide.headingLine2}
                      onChange={(e) =>
                        updateSlide(slide.id, { headingLine2: e.target.value })
                      }
                      placeholder="Heading line 2 (italic serif)"
                    />
                  </div>
                </Field>

                <Field label="Button Label & Link">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      value={slide.ctaLabel}
                      onChange={(e) =>
                        updateSlide(slide.id, { ctaLabel: e.target.value })
                      }
                      placeholder="Shop Now"
                    />
                    <Input
                      value={slide.ctaHref}
                      onChange={(e) =>
                        updateSlide(slide.id, { ctaHref: e.target.value })
                      }
                      placeholder="/shop or /category/jewelry"
                    />
                  </div>
                </Field>

                {/* Main Product Image */}
                <Field
                  label="Main Visual Product"
                  hint="Large portrait photo shown on the right"
                >
                  <div className="space-y-3">
                    <Select
                      value={slide.mainProductSlug}
                      onValueChange={(slug) =>
                        updateSlide(slide.id, {
                          mainProductSlug: slug,
                          mainImageIndex: 0,
                        })
                      }
                    >
                      <SelectTrigger className="w-full max-w-md bg-background">
                        <SelectValue placeholder="Choose product" />
                      </SelectTrigger>
                      <SelectContent position="popper" className="max-h-72">
                        {!productsBySlug.has(slide.mainProductSlug) &&
                          slide.mainProductSlug && (
                            <SelectItem value={slide.mainProductSlug}>
                              {slide.mainProductSlug} (missing)
                            </SelectItem>
                          )}
                        {uniqueProducts.map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {mainImages.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {mainImages.map((url, imgIdx) => {
                          const isSelected = slide.mainImageIndex === imgIdx;
                          return (
                            <button
                              key={`${slide.id}-main-${imgIdx}`}
                              type="button"
                              onClick={() =>
                                updateSlide(slide.id, { mainImageIndex: imgIdx })
                              }
                              className={`relative h-14 w-14 overflow-hidden rounded-lg border-2 transition-all ${
                                isSelected
                                  ? "border-primary ring-2 ring-primary/30"
                                  : "border-border opacity-75 hover:opacity-100"
                              }`}
                              title={`Image #${imgIdx + 1}`}
                            >
                              <ProductImage
                                src={url}
                                alt={`${mainProduct?.name ?? "Product"} image ${imgIdx + 1}`}
                                fill
                                sizes="56px"
                              />
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Selected product has no photos yet.
                      </p>
                    )}
                  </div>
                </Field>

                {/* Detail Inset Image */}
                <Field
                  label="Detail Inset Product"
                  hint="Floating overlapping close-up card"
                >
                  <div className="space-y-3">
                    <Select
                      value={slide.detailProductSlug}
                      onValueChange={(slug) =>
                        updateSlide(slide.id, {
                          detailProductSlug: slug,
                          detailImageIndex: 0,
                        })
                      }
                    >
                      <SelectTrigger className="w-full max-w-md bg-background">
                        <SelectValue placeholder="Choose detail product" />
                      </SelectTrigger>
                      <SelectContent position="popper" className="max-h-72">
                        {!productsBySlug.has(slide.detailProductSlug) &&
                          slide.detailProductSlug && (
                            <SelectItem value={slide.detailProductSlug}>
                              {slide.detailProductSlug} (missing)
                            </SelectItem>
                          )}
                        {uniqueProducts.map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {detailImages.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {detailImages.map((url, imgIdx) => {
                          const isSelected = slide.detailImageIndex === imgIdx;
                          return (
                            <button
                              key={`${slide.id}-detail-${imgIdx}`}
                              type="button"
                              onClick={() =>
                                updateSlide(slide.id, {
                                  detailImageIndex: imgIdx,
                                })
                              }
                              className={`relative h-14 w-14 overflow-hidden rounded-lg border-2 transition-all ${
                                isSelected
                                  ? "border-primary ring-2 ring-primary/30"
                                  : "border-border opacity-75 hover:opacity-100"
                              }`}
                              title={`Image #${imgIdx + 1}`}
                            >
                              <ProductImage
                                src={url}
                                alt={`${detailProduct?.name ?? "Detail product"} image ${imgIdx + 1}`}
                                fill
                                sizes="56px"
                              />
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Selected detail product has no photos yet.
                      </p>
                    )}
                  </div>
                </Field>
              </div>
            </section>
          );
        })}
      </div>

      {/* Save footer */}
      <div className="flex items-center justify-end gap-4 pt-6 border-t border-border">
        <Button type="submit" disabled={isSubmitting || !isDirty} size="sm">
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
