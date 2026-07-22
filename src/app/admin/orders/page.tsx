import { getAllOrdersAdmin, getAutoBookPostExSetting } from "../actions";
import { OrdersAdminClient } from "./OrdersAdminClient";

export default async function AdminOrdersPage() {
  const [orders, autoBookSetting] = await Promise.all([
    getAllOrdersAdmin(),
    getAutoBookPostExSetting(),
  ]);

  return <OrdersAdminClient initialOrders={orders} initialAutoBook={autoBookSetting} />;
}
