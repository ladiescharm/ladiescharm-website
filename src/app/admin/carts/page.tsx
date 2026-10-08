import { Users, ShoppingCart } from "lucide-react";
import { ProductRow } from "@/components/ui/ProductRow";
import { AdminPageHeader } from "@/components/admin/page-header";
import { getAdminCarts, type AdminCart, type AdminCartItem } from "./actions";
import { EmptyCartButton } from "./EmptyCartButton";
import { formatPrice } from "@/lib/utils";
import { getStoreSaleTotals } from "@/lib/item-pricing";
import type { CartItem, SelectedCustomizations } from "@/lib/types";
import { getLiveStoreSale } from "@/app/actions/coupons";
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";

function itemUnitPrice(item: AdminCartItem) {
  const variant = item.product_variants;
  if (variant) return variant.price ?? item.products?.price ?? 0;
  const product = item.products;
  return product?.price ?? 0;
}

export default async function AdminCartsPage() {
  const { carts, error } = await getAdminCarts();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading carts: {error}</div>;
  }

  const storeSale = await getLiveStoreSale();
  const salePercent = storeSale?.discountPercent ?? 0;

  const cartsWithTotals = carts.map((cart: AdminCart) => {
    const items = cart.cart_items ?? [];
    const itemCount = items.reduce((sum: number, item: AdminCartItem) => sum + item.quantity, 0);
    const totals = getStoreSaleTotals(
      items.map((item) => ({ unitPrice: itemUnitPrice(item), quantity: item.quantity })),
      salePercent
    );
    return {
      ...cart,
      items,
      itemCount,
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      saleUnitByIndex: totals.lines.map((l) => l.discountedUnit),
    };
  });

  // Empty carts (everything added then removed) aren't interesting to
  // review here, so only carts that currently hold something are listed —
  // but they still count toward the KPI totals below via nonEmptyCarts.
  const nonEmptyCarts = cartsWithTotals.filter((c) => c.itemCount > 0);
  const guestCartCount = nonEmptyCarts.filter((c) => c.owner?.isAnonymous).length;
  const registeredCartCount = nonEmptyCarts.length - guestCartCount;
  const totalCartValue = nonEmptyCarts.reduce((sum: number, c) => sum + c.total, 0);

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminPageHeader title="Carts" subtitle="See what's currently sitting in shoppers' carts" />

      <div className="px-6 py-8 md:px-8">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-10 gap-y-6 mb-10">
        <div>
          <p className="text-2xl font-bold text-foreground tabular-nums">{nonEmptyCarts.length}</p>
          <p className="text-xs text-muted-foreground mt-1">Active Carts</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-foreground tabular-nums">{registeredCartCount}</p>
          <p className="text-xs text-muted-foreground mt-1">From Registered Accounts</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-foreground tabular-nums">{guestCartCount}</p>
          <p className="text-xs text-muted-foreground mt-1">From Guest Accounts</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-foreground tabular-nums">{formatPrice(totalCartValue)}</p>
          <p className="text-xs text-muted-foreground mt-1">Total Cart Value</p>
        </div>
      </div>

      {nonEmptyCarts.length === 0 ? (
        <Empty>
          <EmptyMedia variant="icon">
            <ShoppingCart className="size-4" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>No active carts right now</EmptyTitle>
            <EmptyDescription>Carts appear here once shoppers add something.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-3">
          {nonEmptyCarts.map((cart) => (
            <div
              key={cart.id}
              className="rounded-2xl border border-border bg-card overflow-hidden transition-colors hover:border-foreground/15"
            >
              {/* ── Summary row ────────────────────────────────────────── */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    {cart.owner?.isAnonymous ? (
                      <>
                        <p className="text-sm font-medium text-foreground">Guest</p>
                        <p className="text-[11px] text-muted-foreground font-mono">{cart.auth_user_id.slice(0, 8)}…</p>
                      </>
                    ) : (
                      <p className="text-sm font-medium text-foreground truncate">{cart.owner?.email ?? "Unknown"}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 pl-13 sm:pl-0">
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                    <ShoppingCart className="w-3.5 h-3.5" />
                    {cart.itemCount} item{cart.itemCount !== 1 ? "s" : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(cart.updated_at).toLocaleString("en-PK", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-foreground tabular-nums">{formatPrice(cart.total)}</p>
                    {cart.discount > 0 && (
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        <span className="line-through">{formatPrice(cart.subtotal)}</span>{" "}
                        <span className="text-primary">-{formatPrice(cart.discount)}</span>
                      </p>
                    )}
                  </div>
                  <EmptyCartButton cartId={cart.id} />
                </div>
              </div>

              {/* ── Items ──────────────────────────────────────────────── */}
              <div className="border-t border-border py-2">
                {cart.items.map((item, index) => {
                  const variantImages = item.product_variants?.variant_images
                    ?.slice()
                    ?.sort((a, b) => ((a.sort_order ?? 0) - (b.sort_order ?? 0)))
                    ?.map((vi) => vi.image_url);
                  const imgUrl = (variantImages && variantImages[0]) || item.products?.product_images?.[0]?.image_url;
                  const unit = itemUnitPrice(item);
                  const saleUnit = cart.saleUnitByIndex[index];
                  const discounted = saleUnit != null && saleUnit < unit;
                  const cartItem: CartItem = {
                    id: String(item.id),
                    cartItemId: `cart-${item.id}`,
                    product: {
                      id: item.products?.id ?? 0,
                      name: item.products?.name ?? "Unknown product",
                      slug: item.products?.slug ?? "",
                      product_description: null,
                      highlights: null,
                      price: unit,
                      cost: null,
                      weight: null,
                      weight_unit: "kg",
                      length: null,
                      width: null,
                      height: null,
                      dimension_unit: "cm",
                      daraz_id: null,
                      category_id: null,
                      hidden: false,
                      inStock: true,
                      stockQuantity: 0,
                      sku: "",
                      physicalSalesCount: 0,
                      salesCount: 0,
                      tags: [],
                      customizations: [],
                      variants: [],
                      images: imgUrl ? [imgUrl] : [],
                    },
                    variantId: null,
                    quantity: item.quantity,
                    customizations: item.options as SelectedCustomizations,
                    specialNote: item.special_note ?? "",
                  };
                  return (
                    <ProductRow
                      key={item.id}
                      item={cartItem}
                      salePrice={discounted ? saleUnit : undefined}
                      quantity={item.quantity}
                      variant="compact"
                      linkProps={{ target: "_blank", rel: "noopener noreferrer" }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
