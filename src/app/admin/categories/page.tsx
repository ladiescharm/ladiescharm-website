import { getAdminCategoriesDetailed } from "../actions";
import Link from "next/link";
import { Plus, Edit, Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function AdminCategoriesPage() {
  const { categories, error } = await getAdminCategoriesDetailed();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading categories: {error}</div>;
  }

  return (
    <div className="px-10 py-10">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Categories</h1>
          <p className="text-sm text-muted-foreground">Manage your product categories</p>
        </div>
        <Link
          href="/admin/categories/new"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </Link>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead>Parent Category</TableHead>
            <TableHead>Sort Order</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories?.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-16 text-sm">
                No categories yet. <Link href="/admin/categories/new" className="text-primary underline underline-offset-2">Add your first one.</Link>
              </TableCell>
            </TableRow>
          )}
          {categories?.map((category: any) => (
            <TableRow key={category.id}>
              <TableCell className="font-medium text-foreground">{category.name}</TableCell>
              <TableCell className="text-muted-foreground text-xs font-mono">{category.slug}</TableCell>
              <TableCell className="text-muted-foreground">
                {category.parent?.name || "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">{category.sort_order}</TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-3">
                  <button className="text-muted-foreground hover:text-foreground transition-colors">
                    <Edit className="w-4 h-4" />
                  </button>
                  <button className="text-muted-foreground hover:text-destructive transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
