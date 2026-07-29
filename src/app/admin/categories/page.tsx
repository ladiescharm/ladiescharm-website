import { getAdminCategoriesDetailed } from "./actions";
import Link from "next/link";
import Image from "next/image";
import { Plus, FolderTree } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CategoryRowActions } from "./CategoryRowActions";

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
            <TableHead>Category</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead>Parent Category</TableHead>
            <TableHead>Products</TableHead>
            <TableHead>Sort Order</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories?.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground py-16 text-sm">
                No categories yet. <Link href="/admin/categories/new" className="text-primary underline underline-offset-2">Add your first one.</Link>
              </TableCell>
            </TableRow>
          )}
          {categories?.map((category: any) => (
            <TableRow key={category.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20">
                    {category.image_url ? (
                      <Image src={category.image_url} alt={category.name} fill sizes="40px" className="object-cover" />
                    ) : (
                      <FolderTree className="h-4 w-4 text-muted-foreground/50" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Link 
                        href={`/category/${category.slug}`} 
                        target="_blank"
                        className="font-medium text-foreground leading-tight hover:underline"
                      >
                        {category.name}
                      </Link>
                      {category.hidden && (
                        <Badge variant="outline" className="text-[11px] text-muted-foreground">
                          Hidden
                        </Badge>
                      )}
                    </div>
                    {category.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 max-w-xs truncate">{category.description}</p>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground text-xs font-mono">{category.slug}</TableCell>
              <TableCell className="text-muted-foreground">
                {category.parent?.name || "—"}
              </TableCell>
              <TableCell>
                <Badge variant={category.product_count > 0 ? "secondary" : "outline"} className="text-[11px]">
                  {category.product_count} product{category.product_count !== 1 ? "s" : ""}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">{category.sort_order}</TableCell>
              <TableCell className="text-right">
                <CategoryRowActions
                  categoryId={category.id}
                  categoryName={category.name}
                  productCount={category.product_count}
                  hidden={category.hidden}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}