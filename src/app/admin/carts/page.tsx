import { Users, ShoppingCart } from "lucide-react";
import { ProductRow } from "@/components/ui/ProductRow";
import { getAdminCarts, type AdminCart, type AdminCartItem } from "./actions";
import { EmptyCartButton } from "./EmptyCartButton";
import { formatPrice } from "@/lib/utils";

function itemUnitPrice(item: AdminCartItem) {
  const variant = item.product_variants;
  if (variant) return variant.special_price ?? variant.price ?? 0;
  const product = item.products;
  return product?.special_price ?? product?.price ?? 0;
}

export default async function AdminCartsPage() {
  const { carts, error } = await getAdminCarts();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading carts: {error}</div>;
  }

  const cartsWithTotals = carts.map((cart: AdminCart) => {
    const items = cart.cart_items ?? [];
    const itemCount = items.reduce((sum: number, item: AdminCartItem) => sum + item.quantity, 0);
    const subtotal = items.reduce((sum: number, item: AdminCartItem) => sum + itemUnitPrice(item) * item.quantity, 0);
    return { ...cart, items, itemCount, subtotal };
  });

  // Empty carts (everything added then removed) aren't interesting to
  // review here, so only carts that currently hold something are listed —
  // but they still count toward the KPI totals below via nonEmptyCarts.
  const nonEmptyCarts = cartsWithTotals.filter((c) => c.itemCount > 0);
  const guestCartCount = nonEmptyCarts.filter((c) => c.owner?.isAnonymous).length;
  const registeredCartCount = nonEmptyCarts.length - guestCartCount;
  const totalCartValue = nonEmptyCarts.reduce((sum: number, c) => sum + c.subtotal, 0);

  return (
    <div className="px-10 py-10">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-foreground mb-1">Carts</h1>
        <p className="text-sm text-muted-foreground">See what&apos;s currently sitting in shoppers&apos; carts</p>
      </div>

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
        <div className="rounded-2xl border border-dashed border-border p-14 text-center">
          <ShoppingCart className="w-8 h-8 text-muted-foreground/50 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground">No active carts right now</p>
          <p className="text-xs text-muted-foreground mt-1">Carts appear here once shoppers add something.</p>
        </div>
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
                  <p className="text-sm font-semibold text-foreground tabular-nums">{formatPrice(cart.subtotal)}</p>
                  <EmptyCartButton cartId={cart.id} />
                </div>
              </div>

              {/* ── Items ──────────────────────────────────────────────── */}
              <div className="border-t border-border p-4 sm:p-5 space-y-2">
                {cart.items.map((item) => {
                  const variantImages = item.product_variants?.variant_images
                    ?.slice()
                    ?.sort((a, b) => ((a.sort_order ?? 0) - (b.sort_order ?? 0)))
                    ?.map((vi) => vi.image_url);
                  const imgUrl = (variantImages && variantImages[0]) || item.products?.product_images?.[0]?.image_url;
                  return (
                    <ProductRow
                      key={item.id}
                      image={imgUrl}
                      name={item.products?.name ?? "Unknown product"}
                      slug={item.products?.slug}
                      variant="compact"
                      linkProps={{ target: "_blank", rel: "noopener noreferrer" }}
                      actions={
                        <div className="text-right shrink-0">
                          <p className="font-medium text-foreground">
                            {formatPrice(itemUnitPrice(item))} × {item.quantity}
                          </p>
                          <p className="text-muted-foreground font-mono">{formatPrice(itemUnitPrice(item) * item.quantity)}</p>
                        </div>
                      }
                    >
                      {Object.keys(item.options).length > 0 && (
                        <p className="text-[11px] text-muted-foreground">
                          {Object.entries(item.options).map(([k, v]) => `${k}: ${v}`).join(", ")}
                        </p>
                      )}
                      {item.special_note && (
                        <p className="text-[11px] text-muted-foreground">{item.special_note}</p>
                      )}
                    </ProductRow>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
