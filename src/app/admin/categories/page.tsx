import { getAdminCategoriesDetailed } from "./actions";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoriesGridClient } from "./CategoriesGridClient";

export default async function AdminCategoriesPage() {
  const { categories, error } = await getAdminCategoriesDetailed();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading categories: {error}</div>;
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-dvh flex-col">
      <div className="flex items-center justify-between shrink-0 border-b border-border bg-background px-6 h-20">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Categories Hierarchy</h1>
          <p className="text-sm text-muted-foreground">
            Manage your store&apos;s root categories and nested subcategories — click any cell to edit inline.
          </p>
        </div>
      </div>

      <CategoriesGridClient
        categories={categories || []}
        toolbarActions={
          <Button variant="outline" size="sm" asChild className="gap-2">
            <Link href="/admin/categories/new">
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </Link>
          </Button>
        }
      />
    </div>
  );
}