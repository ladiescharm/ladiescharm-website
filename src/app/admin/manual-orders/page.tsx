import { ManualOrderClient } from "./ManualOrderClient";
import { requireAdmin, getPostExShippingConfig } from "../actions";

export default async function AdminManualOrdersPage() {
  await requireAdmin();
  // Price shipping from the admin's latest saved PostEx settings rather than the
  // hardcoded defaults, so a rate change in /admin/settings applies here without
  // a code change. Falls back to DEFAULT_SHIPPING_CONFIG if the row is missing.
  const shippingConfig = await getPostExShippingConfig();
  return <ManualOrderClient shippingConfig={shippingConfig} />;
}
