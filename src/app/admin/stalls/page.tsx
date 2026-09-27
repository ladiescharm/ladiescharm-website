import { redirect } from "next/navigation";

export default function AdminStallsRedirect() {
  redirect("/admin/manual-orders");
}
