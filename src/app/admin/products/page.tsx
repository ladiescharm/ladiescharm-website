import { getAdminProducts } from "./actions";
import { getAdminCategories } from "../categories/actions";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DarazSyncButton } from "./DarazSyncButton";
import { SyncStockButton } from "./SyncStockButton";
import { ProductsGridClient, type ProductRow } from "./ProductsGridClient";
import { deriveStatus } from "@/lib/product-status";

export default async function AdminProductsPage() {
  const [{ products, error }, categories] = await Promise.all([
    getAdminProducts(),
    getAdminCategories(),
  ]);

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading products: {error}</div>;
  }

  // Map the typed Product[] into flat grid rows (exact DB values via mapProduct)
  const rows: ProductRow[] = (products ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    image: p.images[0] ?? null,
    sku: p.sku || null,
    daraz_id: p.daraz_id,
    categoryId: p.category_id != null ? String(p.category_id) : "",
    variantCount: p.variants.length,
    stock: p.stockQuantity,
    price: p.price,
    description: p.product_description ?? "",
    highlights: p.highlights ?? "",
    tagsString: p.tags.join(", "),
    is_featured: p.is_featured,
    is_new: p.is_new,
    ...deriveStatus(p.stockQuantity),
  }));

  const categoryOptions = categories.map((c) => ({ id: Number(c.id), name: String(c.name) }));

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-dvh flex-col">
      <div className="flex items-center justify-between shrink-0 border-b border-border bg-background px-6 h-20">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Products</h1>
          <p className="text-sm text-muted-foreground">
            Manage your store&apos;s catalog — click any cell to edit inline.
          </p>
        </div>
      </div>

      <ProductsGridClient
        initialRows={rows}
        categories={categoryOptions}
        toolbarActions={
          <>
            <DarazSyncButton />
            <SyncStockButton />
            <Button variant="outline" size="sm" asChild className="gap-2">
              <Link href="/admin/products/new">
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
