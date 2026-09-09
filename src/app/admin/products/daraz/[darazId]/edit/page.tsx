import { notFound } from "next/navigation";
import { getDarazProductDetail } from "@/lib/daraz-sync";
import { getAdminCategories } from "../../../../categories/actions";
import { ProductFormShared } from "../../../ProductFormShared";
import { createAdminClient } from "@/utils/supabase/admin";
import { normalizeDraftForEdit } from "./normalizeDraftForEdit";

interface EditDraftProps {
  params: Promise<{ darazId: string }>;
}

/** Manual edit of a not-yet-listed Daraz draft — same form /edit uses, saves back to the draft. */
export default async function EditDraftPage({ params }: EditDraftProps) {
  const { darazId } = await params;
  const admin = createAdminClient();

  const [detail, draftRow, categoriesResult] = await Promise.all([
    getDarazProductDetail(darazId),
    admin
      .from("daraz_ids")
      .select("draft")
      .eq("daraz_id", Number(darazId))
      .maybeSingle<{ draft: Record<string, unknown> | null }>(),
    getAdminCategories(),
  ]);
  const draft = draftRow.data?.draft;
  if (!detail || !draft) notFound();

  const existingProduct = normalizeDraftForEdit(draft, detail);

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <ProductFormShared categories={categoriesResult} existingProduct={existingProduct} draftDarazId={darazId} />
    </div>
  );
}