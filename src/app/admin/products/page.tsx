import { getAdminProducts } from "./actions";
import { getAdminCategoriesDetailed } from "../categories/actions";
import { getDarazAskChannelSetting } from "../actions";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DarazSyncAllButton } from "./DarazSyncAllButton";
import { DarazSyncModalButton } from "./DarazSyncModal";
import { ProductsGridClient, type ProductRow } from "./ProductsGridClient";
import { deriveStatus } from "@/lib/product-status";
import { getProductIssues } from "@/lib/product-issues";
import { ProductIssuesButton } from "./ProductIssuesButton";
import { formatPrice } from "@/lib/utils";
import { AdminPageHeader } from "@/components/admin/page-header";

// 0 (or negative) DB prices mean "unpriced" — null them app-side only.
// Cost is a real value at 0, so it's never normalized.
const sellablePrice = (n: number | null | undefined): number | null =>
  n != null && n > 0 ? n : null;

// Selling price range across variants ("Rs 800 – 1,200"), or a single price
// when all variants share one, else null (no pricing info).
function variantPriceRange(prices: number[]): string | null {
  const valid = prices.filter((n) => Number.isFinite(n) && n > 0);
  if (valid.length === 0) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  return min === max ? formatPrice(min) : `${formatPrice(min)} – ${formatPrice(max)}`;
}

export default async function AdminProductsPage() {
  const [{ products, error }, categoriesResult, darazChannel] = await Promise.all([
    getAdminProducts(),
    getAdminCategoriesDetailed(),
    getDarazAskChannelSetting(),
  ]);
  const categories = categoriesResult.categories ?? [];

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading products: {error}</div>;
  }

  // Map the typed Product[] into flat grid rows (exact DB values via mapProduct)
  const rows: ProductRow[] = (products ?? []).map((p) => {
    const hasVariants = p.variants.length > 0;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      image: p.images[0] ?? null,
      sku: hasVariants ? null : (p.sku || null),
      daraz_id: p.daraz_id,
      whatsapp_pushed_at: p.whatsapp_pushed_at
        ? new Date(p.whatsapp_pushed_at).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : null,
      categoryId: p.category_id != null ? String(p.category_id) : "",
      variantCount: p.variants.length,
      variants: hasVariants
        ? p.variants.map((v) => ({
            id: v.id,
            label: Object.values(v.options).join(" / "),
            price: v.price,
            stock: v.stock,
            cost: v.cost,
            sku: v.sku,
          }))
        : [],
      stock: p.stockQuantity,
      price: sellablePrice(p.price),
      // Variant products price/sku/stock live on the variants; the storefront
      // prices come from a range across variants, not the product row.
      priceRange: hasVariants
        ? variantPriceRange(p.variants.map((v) => v.price))
        : null,
      costRange: hasVariants
        ? variantPriceRange(
            p.variants.map((v) => v.cost).filter((n): n is number => n != null)
          )
        : null,
      cost: hasVariants ? null : p.cost,
      physicalSaleCount: p.physicalSalesCount,
      description: p.product_description ?? "",
      highlights: p.highlights ?? "",
      tagsString: p.tags.join(", "),
      hidden: p.hidden,
      ...deriveStatus(p.stockQuantity),
    };
  });

  // Subcategories read as "Parent › Child" so hierarchy is visible in the cell
  const categoryOptions = categories
    .map((c) => ({
      id: Number(c.id),
      name: c.parent ? `${c.parent.name} › ${c.name}` : String(c.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Only the flagged rows cross the server/client boundary — not the catalog.
  const issueItems = rows.flatMap((row) => {
    const issues = getProductIssues(row);
    return issues.length > 0
      ? [{ id: row.id, name: row.name, image: row.image, issues }]
      : [];
  });

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-5rem)] flex-col">
      <AdminPageHeader
        title="Products"
        subtitle="Manage your store&apos;s catalog — click any cell to edit inline."
      />

      <ProductsGridClient
        initialRows={rows}
        categories={categoryOptions}
        toolbarActions={
          <>
            <Button variant="outline" size="sm" asChild className="gap-2">
              <Link href="/admin/products/new" target="_blank" rel="noopener">
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </Link>
            </Button>
            <ProductIssuesButton items={issueItems} />
            {darazChannel === "web" ? <DarazSyncModalButton /> : <DarazSyncAllButton />}
          </>
        }
      />
    </div>
  );
}
