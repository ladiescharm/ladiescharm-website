"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Category } from "@/lib/types";
import { createCategory, CreateCategoryInput, uploadImage } from "../../actions";
import { Upload } from "lucide-react";

// ── Reusable section heading ────────────────────────────────────────────────

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border mb-6">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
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

type ParentCategoryOption = Pick<Category, "id" | "name">;

export function CategoryForm({ parentCategories }: { parentCategories: ParentCategoryOption[] }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [parentId, setParentId] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (!name) throw new Error("Category name is required");

      const payload: CreateCategoryInput = {
        name,
        slug,
        description,
        imageUrl,
        parentId: parentId ? Number(parentId) : null,
        sortOrder: Number(sortOrder) || 0,
      };

      const result = await createCategory(payload);
      
      if (result.error) throw new Error(result.error);
      
      toast.success("Category created successfully!");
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
    <form onSubmit={handleSubmit} className="space-y-12">
      <div>
        <SectionHeading title="Category Details" />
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
              {parentCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          
          <Field label="Description">
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description of this category..." className="min-h-25" />
          </Field>
          
          <Field label="Image URL" hint="Provide a link or upload a file">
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
          </Field>
          
          <Field label="Sort Order" hint="Lower numbers appear first">
            <Input type="number" value={sortOrder} onChange={e => setSortOrder(Number(e.target.value))} className="max-w-30" />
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
          {isSubmitting ? "Saving…" : "Save Category"}
        </Button>
      </div>
    </form>
  );
}
