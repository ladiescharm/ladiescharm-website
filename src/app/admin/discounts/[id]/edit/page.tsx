import { notFound } from "next/navigation";
import { getAdminDiscountCodeForEdit } from "../../actions";
import { DiscountFormShared, type ExistingDiscountData } from "../../DiscountFormShared";

export default async function EditDiscountCodePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const discountId = Number(id);
  if (!Number.isFinite(discountId)) notFound();

  const result = await getAdminDiscountCodeForEdit(discountId);
  if (result.error || !result.discountCode) notFound();

  const row = result.discountCode;
  const existingDiscount: ExistingDiscountData = {
    id: row.id,
    code: row.code,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minOrderValue: row.min_order_value,
    startDate: row.start_date,
    endDate: row.end_date,
    usageLimit: row.usage_limit,
    timesUsed: row.times_used,
    isActive: row.is_active,
    activationMode: row.activation_mode,
    eventWindowDays: row.event_window_days,
  };

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <DiscountFormShared existingDiscount={existingDiscount} />
    </div>
  );
}
