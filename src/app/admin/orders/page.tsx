import { getAllOrdersAdmin } from "../actions";
import { OrdersAdminClient } from "./OrdersAdminClient";

export default async function AdminOrdersPage() {
  const orders = await getAllOrdersAdmin();

  return <OrdersAdminClient initialOrders={orders} />;
}
