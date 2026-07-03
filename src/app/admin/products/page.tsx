import { getAdminProducts } from "../actions";
import Link from "next/link";
import { Plus, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Stock</TableHead>
            <TableHead>Price</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products?.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground py-16 text-sm">
                No products yet. <Link href="/admin/products/new" className="text-primary underline underline-offset-2">Add your first one.</Link>
              </TableCell>
            </TableRow>
          )}
          {products?.map((product: any) => {
            const variants = product.product_variants || [];
            const totalStock = variants.reduce((acc: number, v: any) => acc + v.stock, 0);
            const prices = variants.map((v: any) => v.price).filter(Boolean);
            const minPrice = prices.length ? Math.min(...prices) : 0;
            const hasSpecialPrice = variants.some((v: any) => v.special_price != null);

            return (
              <TableRow key={product.id}>
                <TableCell className="font-medium text-foreground">
                  <span>{product.name}</span>
                  <span className="flex gap-1 mt-1">
                    {product.is_featured && <Badge variant="secondary" className="text-[10px] py-0 h-4">Featured</Badge>}
                    {product.is_new && <Badge variant="outline" className="text-[10px] py-0 h-4 border-primary text-primary">New</Badge>}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{product.categories?.name ?? "—"}</TableCell>
                <TableCell>
                  {totalStock > 0 ? (
                    <span className="text-xs text-green-700 font-medium">In Stock</span>
                  ) : (
                    <span className="text-xs text-destructive font-medium">Out of Stock</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{totalStock}</TableCell>
                <TableCell className="text-muted-foreground">
                  {prices.length ? `Rs. ${minPrice.toLocaleString()}` : "—"}
                  {hasSpecialPrice && <span className="text-primary text-xs ml-1">↓ Sale</span>}
                </TableCell>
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
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
