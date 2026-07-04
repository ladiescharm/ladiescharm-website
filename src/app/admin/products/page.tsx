import { getAdminProducts } from "../actions";
import Link from "next/link";
import { Plus, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductRowActions } from "./ProductRowActions";

function formatCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString()}`;
}

export default async function AdminProductsPage() {
  const { products, error } = await getAdminProducts();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading products: {error}</div>;
  }

  return (
    <div className="px-10 py-10">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Products</h1>
          <p className="text-sm text-muted-foreground">Manage your store's catalog</p>
        </div>
        <Link
          href="/admin/products/new"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </Link>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Variants</TableHead>
            <TableHead>Stock</TableHead>
            <TableHead>Price</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products?.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground py-16 text-sm">
                No products yet. <Link href="/admin/products/new" className="text-primary underline underline-offset-2">Add your first one.</Link>
              </TableCell>
            </TableRow>
          )}
          {products?.map((product: any) => {
            const variants = product.product_variants || [];
            const variantCount = variants.length;
            const totalStock = variants.reduce((acc: number, v: any) => acc + (v.stock ?? 0), 0);
            const prices = variants.map((v: any) => v.price).filter((p: any) => p != null);
            const minPrice = prices.length ? Math.min(...prices) : 0;
            const maxPrice = prices.length ? Math.max(...prices) : 0;
            const hasPriceRange = prices.length > 1 && minPrice !== maxPrice;
            const hasSpecialPrice = variants.some((v: any) => v.special_price != null);
            const lowStockThreshold = 5;
            const outOfStockVariantCount = variants.filter((v: any) => (v.stock ?? 0) <= 0).length;

            const sortedImages = (product.product_images ?? [])
              .slice()
              .sort((a: any, b: any) => a.sort_order - b.sort_order);
            const thumbnailUrl = sortedImages[0]?.image_url as string | undefined;

            let stockBadge: { label: string; className: string };
            if (totalStock <= 0) {
              stockBadge = { label: "Out of stock", className: "text-destructive" };
            } else if (totalStock <= lowStockThreshold) {
              stockBadge = { label: "Low stock", className: "text-amber-600" };
            } else {
              stockBadge = { label: "In stock", className: "text-green-700" };
            }

            return (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20">
                      {thumbnailUrl ? (
                        <img src={thumbnailUrl} alt={product.name} className="h-full w-full object-cover" />
                      ) : (
                        <Package className="h-4 w-4 text-muted-foreground/50" />
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-foreground leading-tight">{product.name}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
                        {product.sku && <span className="text-[11px] font-mono text-muted-foreground">{product.sku}</span>}
                        {product.is_featured && <Badge variant="secondary" className="text-[10px] py-0 h-4">Featured</Badge>}
                        {product.is_new && <Badge variant="outline" className="text-[10px] py-0 h-4 border-primary text-primary">New</Badge>}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{product.categories?.name ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">
                  {variantCount > 0 ? `${variantCount} variant${variantCount !== 1 ? "s" : ""}` : "Single"}
                  {outOfStockVariantCount > 0 && variantCount > 0 && (
                    <span className="block text-[11px] text-destructive mt-0.5">{outOfStockVariantCount} out of stock</span>
                  )}
                </TableCell>
                <TableCell>
                  <span className={`text-xs font-medium ${stockBadge.className}`}>{stockBadge.label}</span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">{totalStock} units</span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {prices.length ? (
                    <>
                      {hasPriceRange ? `${formatCurrency(minPrice)} – ${formatCurrency(maxPrice)}` : formatCurrency(minPrice)}
                      {hasSpecialPrice && <span className="block text-primary text-[11px] mt-0.5">On sale</span>}
                    </>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  {totalStock > 0 ? (
                    <Badge variant="outline" className="text-[11px] border-green-600/40 text-green-700">Active</Badge>
                  ) : (
                    <Badge variant="outline" className="text-[11px] border-destructive/40 text-destructive">Unavailable</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <ProductRowActions productId={product.id} productName={product.name} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}