import { getAdminCategoriesDetailed } from "./actions";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoriesGridClient } from "./CategoriesGridClient";
import { AdminPageHeader } from "@/components/admin/page-header";

export default async function AdminCategoriesPage() {
  const { categories, error } = await getAdminCategoriesDetailed();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading categories: {error}</div>;
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-5rem)] flex-col">
      <AdminPageHeader
        title="Categories Hierarchy"
        subtitle="Manage your store&apos;s root categories and nested subcategories — click any cell to edit inline."
      />

      <CategoriesGridClient
        categories={categories || []}
        toolbarActions={
          <Button variant="outline" size="sm" asChild className="gap-2">
            <Link href="/admin/categories/new" target="_blank" rel="noopener">
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </Link>
          </Button>
        }
      />
    </div>
  );
}