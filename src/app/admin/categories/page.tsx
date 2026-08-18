import { getAdminCategoriesDetailed } from "./actions";
import Link from "next/link";
import { Plus } from "lucide-react";
import { CategoryTreeTable } from "./CategoryTreeTable";

export default async function AdminCategoriesPage() {
  const { categories, error } = await getAdminCategoriesDetailed();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading categories: {error}</div>;
  }

  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-7xl mx-auto space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Categories Hierarchy</h1>
          <p className="text-sm text-muted-foreground">
            Manage your store's root categories and nested subcategories in a tree structure.
          </p>
        </div>
        <Link
          href="/admin/categories/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors shadow-2xs"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </Link>
      </div>

      <CategoryTreeTable categories={categories || []} />
    </div>
  );
}