import { getAllOrdersAdmin, getPackingChargeSetting } from "../actions";
import { OrdersAdminClient } from "./OrdersAdminClient";
import { DarazSalesImportTab } from "./DarazSalesImportTab";
import { AdminPageHeader } from "@/components/admin/page-header";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const { section } = await searchParams;

  // Sub-entry of its own — skip the orders query entirely.
  if (section === "import-sales") {
    return (
      <div className="flex min-h-dvh flex-col">
        <AdminPageHeader
          title="Import from Daraz"
          subtitle="Bulk-update units sold on website products from Daraz seller data."
        />
        <div className="px-6 py-8 md:px-8">
          <DarazSalesImportTab />
        </div>
      </div>
    );
  }

  const [orders, packingCharge] = await Promise.all([
    getAllOrdersAdmin(),
    getPackingChargeSetting(),
  ]);

  return <OrdersAdminClient initialOrders={orders} packingCharge={packingCharge} />;
}
