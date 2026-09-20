import { getAllOrdersAdmin, getPackingChargeSetting } from "../actions";
import { OrdersAdminClient } from "./OrdersAdminClient";

export default async function AdminOrdersPage() {
  const [orders, packingCharge] = await Promise.all([
    getAllOrdersAdmin(),
    getPackingChargeSetting(),
  ]);

  return <OrdersAdminClient initialOrders={orders} packingCharge={packingCharge} />;
}
