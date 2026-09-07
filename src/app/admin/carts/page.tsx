import { Users, ShoppingCart } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductRow } from "@/components/ui/ProductRow";
import { getAdminCarts, type AdminCart, type AdminCartItem } from "./actions";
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

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Items</TableHead>
            <TableHead>Subtotal</TableHead>
            <TableHead>Last Updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {nonEmptyCarts.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground py-16 text-sm">
                No active carts right now.
              </TableCell>
            </TableRow>
          )}
          {nonEmptyCarts.map((cart) => (
            <TableRow key={cart.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    {cart.owner?.isAnonymous ? (
                      <>
                        <p className="text-sm font-medium text-foreground">Guest</p>
                        <p className="text-[11px] text-muted-foreground font-mono">{cart.auth_user_id.slice(0, 8)}…</p>
                      </>
                    ) : (
                      <p className="text-sm font-medium text-foreground">{cart.owner?.email ?? "Unknown"}</p>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                  <ShoppingCart className="h-3 w-3" />
                  {cart.itemCount} item{cart.itemCount !== 1 ? "s" : ""}
                </div>
                <div className="space-y-2 min-w-[240px]">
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
                        {item.special_note && (
                          <p className="text-[11px] text-muted-foreground">{item.special_note}</p>
                        )}
                      </ProductRow>
                    );
                  })}
                </div>
              </TableCell>
              <TableCell className="text-sm font-semibold text-foreground tabular-nums">{formatPrice(cart.subtotal)}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {new Date(cart.updated_at).toLocaleString("en-PK", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
