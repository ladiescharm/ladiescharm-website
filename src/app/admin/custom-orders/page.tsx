import { redirect } from "next/navigation";

export default function AdminCustomOrdersRedirect() {
  redirect("/admin/manual-orders");
}
