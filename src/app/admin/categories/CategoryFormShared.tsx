"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import type { Category } from "@/lib/types";
import { uploadImage } from "../actions";
import { createCategory, updateCategory, CreateCategoryInput, UpdateCategoryInput } from "./actions";
import { Upload, Image as ImageIcon, Trash2, Sparkles, Loader2, FolderTree, Save } from "lucide-react";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";

// ── Reusable section heading ────────────────────────────────────────────────

function SectionHeading({
  title,
  icon: Icon,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border mb-6">
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      </div>
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({
  icon: Icon,
  message,
}: {
  icon: React.ComponentType<{ className?: string }>;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/10 py-8 text-center">
      <Icon className="h-5 w-5 text-muted-foreground/60" />
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

// ── Field row ───────────────────────────────────────────────────────────────

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[200px_1fr] gap-6 items-start py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

type ParentCategoryOption = {
  id: number;
  name: string;
  parent?: { id: number; name: string } | null;
};

const parentLabel = (c: ParentCategoryOption) =>
  c.parent ? `${c.parent.name} › ${c.name}` : c.name;

export function CategoryForm({
  parentCategories,
  existingCategory,
}: {
  parentCategories: ParentCategoryOption[];
  existingCategory?: any;
}) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditMode = Boolean(existingCategory);

  const [name, setName] = useState(existingCategory?.name ?? "");
  const [slug, setSlug] = useState(existingCategory?.slug ?? "");
  const [description, setDescription] = useState(existingCategory?.description ?? "");
  const [imageUrl, setImageUrl] = useState(existingCategory?.image_url ?? "");
  const [parentId, setParentId] = useState(existingCategory?.parent_id ? String(existingCategory.parent_id) : "");
  const [sortOrder, setSortOrder] = useState(existingCategory?.sort_order ?? 0);
  const [hidden, setHidden] = useState(existingCategory?.hidden ?? false);
  const [isUploading, setIsUploading] = useState(false);

  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiDialogOpen, setIsAiDialogOpen] = useState(false);
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // For dirty state in edit mode, we could do a deep comparison, but since
  // this is a simple form, just checking if they typed anything beyond initial is fine.
  const initialSnapshotRef = useRef(JSON.stringify({
    name: existingCategory?.name ?? "",
    slug: existingCategory?.slug ?? "",
    description: existingCategory?.description ?? "",
    imageUrl: existingCategory?.image_url ?? "",
    parentId: existingCategory?.parent_id ? String(existingCategory.parent_id) : "",
    sortOrder: existingCategory?.sort_order ?? 0,
    hidden: existingCategory?.hidden ?? false,
  }));
  const currentSnapshot = JSON.stringify({ name, slug, description, imageUrl, parentId, sortOrder, hidden });
  
  const isDirty = currentSnapshot !== initialSnapshotRef.current || Boolean(aiPrompt);
  const { setClean } = useUnsavedChangesGuard(isDirty);
  const hasSavedRef = useRef(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const input = e.target;
    if (!file) return;

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append("file", file);

      const result = await uploadImage(formData);

      if (result.error) throw new Error(result.error);
      if (result.url) {
        setImageUrl(result.url);
        toast.success("Image uploaded successfully");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error uploading image";
      toast.error(message);
    } finally {
      setIsUploading(false);
      input.value = "";
    }
  };

  const applyGeneratedCategoryData = (payload: {
    name?: string;
    slug?: string;
    description?: string;
    parentCategory?: string;
  }) => {
    const matchedParent = parentCategories.find(
      c => c.name.toLowerCase() === (payload.parentCategory ?? "").toLowerCase()
    );

    setName(payload.name ?? "");
    setSlug(payload.slug ?? "");
    setDescription(payload.description ?? "");
    setParentId(matchedParent ? String(matchedParent.id) : "");
    setAiPrompt("");
    setIsAiDialogOpen(false);
    toast.success("Category form filled from AI suggestion");
  };

  const handleAiFill = async () => {
    if (!aiPrompt.trim()) return;

    setIsAiGenerating(true);
    try {
      const response = await fetch("/api/admin/ai-category", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt, parentCategories: parentCategories.map(c => c.name) }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate category details");
      applyGeneratedCategoryData(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate category details";
      toast.error(message);
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (!name) throw new Error("Category name is required");

      if (isEditMode) {
        const payload: UpdateCategoryInput = {
          categoryId: existingCategory.id,
          name,
          slug,
          description,
          imageUrl,
          parentId: parentId ? Number(parentId) : undefined,
          sortOrder: Number(sortOrder) || 0,
          hidden,
        };
        const result = await updateCategory(payload);
        if (result.error) throw new Error(result.error);
        toast.success("Category updated successfully!");
      } else {
        const payload: CreateCategoryInput = {
          name,
          slug,
          description,
          imageUrl,
          parentId: parentId ? Number(parentId) : undefined,
          sortOrder: Number(sortOrder) || 0,
          hidden,
        };
        const result = await createCategory(payload);
        if (result.error) throw new Error(result.error);
        toast.success("Category created successfully!");
      }

      hasSavedRef.current = true;
      setClean();
      router.push("/admin/categories");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-12">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground mb-1">
              {isEditMode ? `Edit Category: ${existingCategory.name}` : "Add Category"}
            </h1>
            <p className="text-muted-foreground text-sm">
              {isEditMode ? "Update the details for this category." : "Create a new product category."}
            </p>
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
                <DialogTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Describe the category
                </DialogTitle>
                <DialogDescription>
                  Tell Gemini what the category is about. The form will be populated for you.
                </DialogDescription>
              </DialogHeader>
              <Textarea
                value={aiPrompt}
                onChange={e => setAiPrompt(e.target.value)}
                placeholder="Example: A category for handmade beaded bracelets, nested under Jewelry..."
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

        <div>
          <SectionHeading title="Category Details" icon={FolderTree} />
          <div className="space-y-0">
            <Field label="Name" hint="Required">
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Necklaces" required />
            </Field>

            <Field label="Slug" hint="Auto-generated if blank">
              <Input value={slug} onChange={e => setSlug(e.target.value)} placeholder="necklaces" />
            </Field>

            <Field label="Parent Category" hint="Nest this under an existing category">
              <select
                value={parentId}
                onChange={e => setParentId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">None (Top-level Category)</option>
                {parentCategories
                    .slice()
                    .sort((a, b) => parentLabel(a).localeCompare(parentLabel(b)))
                    .map(c => <option key={c.id} value={c.id}>{parentLabel(c)}</option>)}
              </select>
            </Field>

            <Field label="Description">
              <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description of this category..." className="min-h-25" />
            </Field>

            <Field label="Image" hint="Provide a link or upload a file">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://..." className="flex-1" />
                  <div className="relative">
                    <Button type="button" variant="outline" disabled={isUploading} className="border-border text-foreground hover:bg-muted relative overflow-hidden">
                      {isUploading ? "Uploading..." : <><Upload className="w-4 h-4 mr-2" /> Upload</>}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                        disabled={isUploading}
                      />
                    </Button>
                  </div>
                </div>
                {imageUrl ? (
                  <div className="group relative w-40 overflow-hidden rounded-lg border border-border bg-muted/20">
                    <img src={imageUrl} alt="Category image preview" className="h-28 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImageUrl("")}
                      className="absolute right-2 top-2 rounded-full bg-background/90 p-1 text-muted-foreground shadow-sm transition-colors hover:text-destructive"
                      aria-label="Remove image"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <EmptyState icon={ImageIcon} message="No image yet — add one so this category looks good in menus and listings." />
                )}
              </div>
            </Field>

            <Field label="Sort Order" hint="Lower numbers appear first">
              <Input type="number" value={sortOrder} onChange={e => setSortOrder(Number(e.target.value))} className="max-w-30" />
            </Field>

            <Field label="Hidden" hint="Hide this category from the storefront without deleting it">
              <div className="flex items-center gap-3">
                <Switch checked={hidden} onCheckedChange={setHidden} />
                <span className="text-sm text-muted-foreground">
                  {hidden ? "Hidden — not visible to customers" : "Visible to customers"}
                </span>
              </div>
            </Field>
          </div>
        </div>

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
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save Category
              </>
            )}
          </Button>
        </div>
      </form>
    </>
  );
}