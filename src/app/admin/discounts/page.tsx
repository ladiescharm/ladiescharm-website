import Link from "next/link";
import { Plus, Percent } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getAdminDiscountCodes } from "./actions";
import { DiscountRowActions } from "./DiscountRowActions";

function formatValue(discount: { discount_type: string; discount_value: number | null }) {
  if (discount.discount_type === "free_shipping") return "Free shipping";
  if (discount.discount_type === "percentage") return `${discount.discount_value ?? 0}%`;
  return `Rs. ${(discount.discount_value ?? 0).toLocaleString()}`;
}

function getStatus(discount: {
  is_active: boolean;
  start_date: string;
  end_date: string | null;
  usage_limit: number | null;
  times_used: number;
}) {
  const now = new Date();
  if (!discount.is_active) {
    return { label: "Inactive", className: "border-muted-foreground/40 text-muted-foreground" };
  }
  if (discount.end_date && new Date(discount.end_date) < now) {
    return { label: "Expired", className: "border-destructive/40 text-destructive" };
  }
  if (new Date(discount.start_date) > now) {
    return { label: "Scheduled", className: "border-blue-500/40 text-blue-600" };
  }
  if (discount.usage_limit != null && discount.times_used >= discount.usage_limit) {
    return { label: "Limit reached", className: "border-amber-500/40 text-amber-600" };
  }
  return { label: "Active", className: "border-green-600/40 text-green-700" };
}

export default async function AdminDiscountsPage() {
  const { discountCodes, error } = await getAdminDiscountCodes();

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading discount codes: {error}</div>;
  }

  return (
    <div className="px-10 py-10">
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Discount Codes</h1>
          <p className="text-sm text-muted-foreground">Manage promo codes shoppers can apply at checkout</p>
        </div>
        <Link
          href="/admin/discounts/new"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Discount Code
        </Link>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Min. Order</TableHead>
            <TableHead>Usage</TableHead>
            <TableHead>Mode</TableHead>
            <TableHead>Validity</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {discountCodes.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center text-muted-foreground py-16 text-sm">
                No discount codes yet.{" "}
                <Link href="/admin/discounts/new" className="text-primary underline underline-offset-2">
                  Create your first one.
                </Link>
              </TableCell>
            </TableRow>
          )}
          {discountCodes.map((discount: any) => {
            const status = getStatus(discount);
            return (
              <TableRow key={discount.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <Percent className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-mono text-sm font-medium text-foreground">{discount.code}</span>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{formatValue(discount)}</TableCell>
                <TableCell className="text-muted-foreground">
                  {discount.min_order_value != null ? `Rs. ${discount.min_order_value.toLocaleString()}` : "—"}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {discount.times_used}
                  {discount.usage_limit != null ? ` / ${discount.usage_limit}` : " / ∞"}
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={`text-[11px] ${
                      discount.activation_mode === "event_based"
                        ? "border-purple-500/40 text-purple-600"
                        : "border-muted-foreground/40 text-muted-foreground"
                    }`}
                  >
                    {discount.activation_mode === "event_based" ? "Event" : "Fixed"}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  <div>
                    {new Date(discount.start_date).toLocaleDateString("en-PK", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                  <div>
                    {discount.end_date
                      ? `to ${new Date(discount.end_date).toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}`
                      : "No end date"}
                  </div>
                  {discount.activation_mode === "event_based" && (
                    <div className="text-purple-600 mt-0.5">+{discount.event_window_days}d per customer</div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={`text-[11px] ${status.className}`}>
                    {status.label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <DiscountRowActions discountId={discount.id} discountCode={discount.code} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
