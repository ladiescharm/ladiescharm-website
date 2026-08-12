import { StallOrderClient } from "./StallOrderClient";
import { requireAdmin } from "../actions";

export default async function AdminStallsPage() {
  await requireAdmin();
  return <StallOrderClient />;
}
