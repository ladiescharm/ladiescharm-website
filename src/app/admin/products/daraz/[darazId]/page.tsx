import { notFound } from "next/navigation";
import { getDarazProductDetail, getWebReplyChain } from "@/lib/daraz-sync";
import { getAdminCategories } from "../../../categories/actions";
import { createAdminClient } from "@/utils/supabase/admin";
import { ProductFormShared } from "../../ProductFormShared";
import { normalizeDraftForEdit } from "./edit/normalizeDraftForEdit";

interface DarazPreviewProps {
  params: Promise<{ darazId: string }>;
}

export const maxDuration = 60;

/** Single shared page for a not-yet-listed Daraz draft — storefront preview and edit form tabs + AI chat rail. */
export default async function DarazPreviewPage({ params }: DarazPreviewProps) {
  const { darazId } = await params;
  const admin = createAdminClient();

  const [detail, draftRow, categories, replyChain] = await Promise.all([
    getDarazProductDetail(darazId),
    admin
      .from("daraz_ids")
      .select("draft")
      .eq("daraz_id", Number(darazId))
      .maybeSingle<{ draft: Record<string, unknown> | null }>(),
    getAdminCategories(),
    getWebReplyChain(darazId),
  ]);
  const draft = draftRow.data?.draft;
  if (!detail || !draft) notFound();

  return (
    <ProductFormShared
      categories={categories}
      existingProduct={normalizeDraftForEdit(draft, detail)}
      draftDarazId={darazId}
      initialView="preview"
      initialMessages={replyChain.map((m: { direction: string; body: string }) => ({
        role: m.direction === "in" ? "admin" : "ai",
        text: m.body,
      }))}
    />
  );
}