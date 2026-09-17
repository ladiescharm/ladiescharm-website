import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAdminDiscountCodes, getDiscountToggles, getShippingDiscounts, getReferralLinkConfig, listReferralOptions } from "./actions";
import { DiscountsGridClient, type DiscountRow } from "./DiscountsGridClient";
import { DiscountToggles } from "./DiscountToggles";

function toDateOnly(value: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export default async function AdminDiscountsPage() {
  const [{ discountCodes, error }, toggles, shippingDiscounts, referralConfig, referralOptions] = await Promise.all([
    getAdminDiscountCodes(),
    getDiscountToggles(),
    getShippingDiscounts(),
    getReferralLinkConfig(),
    listReferralOptions(),
  ]);

  if (error) {
    return <div className="px-10 py-10 text-destructive text-sm">Error loading discounts: {error}</div>;
  }

  const rows: DiscountRow[] = discountCodes.map((d: Record<string, unknown>) => ({
    id: d.id as number,
    code: d.code as string,
    discount_type: String(d.discount_type ?? "percentage"),
    discount_value: (d.discount_value as number | null) ?? null,
    min_order_value: (d.min_order_value as number | null) ?? null,
    usage_limit: (d.usage_limit as number | null) ?? null,
    times_used: (d.times_used as number) ?? 0,
    start_date: toDateOnly(d.start_date as string),
    end_date: toDateOnly(d.end_date as string | null),
    is_active: Boolean(d.is_active),
    status_label: "",
    status_tone: "gray",
  }));
  // Status is derived; compute it once server-side too
  for (const row of rows) {
    const now = new Date();
    if (!row.is_active) { row.status_label = "Inactive"; row.status_tone = "gray"; }
    else if (row.end_date && new Date(row.end_date) < now) { row.status_label = "Expired"; row.status_tone = "red"; }
    else if (new Date(row.start_date) > now) { row.status_label = "Scheduled"; row.status_tone = "blue"; }
    else if (row.usage_limit != null && row.times_used >= row.usage_limit) { row.status_label = "Limit reached"; row.status_tone = "amber"; }
    else { row.status_label = "Active"; row.status_tone = "green"; }
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-dvh flex-col">
      <div className="flex items-center justify-between shrink-0 border-b border-border bg-background px-6 h-20">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">Discounts</h1>
          <p className="text-sm text-muted-foreground">
            Manage promo codes shoppers can apply at checkout — click any cell to edit inline.
          </p>
        </div>
      </div>

      <DiscountToggles
        signupReward={toggles.signupReward}
        storeSale={toggles.storeSale}
        shippingDiscounts={shippingDiscounts}
        referralConfig={referralConfig}
        referralOptions={referralOptions}
      />

      <DiscountsGridClient
        initialRows={rows}
        toolbarActions={
          <Button variant="outline" size="sm" asChild className="gap-2">
            <Link href="/admin/discounts/new">
              <Plus className="w-3.5 h-3.5" />
              Add Discount Code
            </Link>
          </Button>
        }
      />
    </div>
  );
}
