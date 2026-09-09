import { notFound } from "next/navigation";
import { getDarazProductDetail, getWebReplyChain } from "@/lib/daraz-sync";
import { getTopCategories, getSubcategories } from "@/lib/data/categories";
import { buildDraftProduct } from "@/lib/daraz-sync";
import { createAdminClient } from "@/utils/supabase/admin";
import { DarazPreview } from "./DarazPreview";

interface DarazPreviewProps {
  params: Promise<{ darazId: string }>;
}

export const maxDuration = 60;

/** Admin preview of a not-yet-listed Daraz draft, in the real storefront layout. */
export default async function DarazPreviewPage({ params }: DarazPreviewProps) {
  const { darazId } = await params;
  const admin = createAdminClient();

  const [detail, draftRow, topCategories, replyChain] = await Promise.all([
    getDarazProductDetail(darazId),
    admin
      .from("daraz_ids")
      .select("draft")
      .eq("daraz_id", Number(darazId))
      .maybeSingle<{ draft: Record<string, unknown> | null }>(),
    getTopCategories(),
    getWebReplyChain(darazId),
  ]);
  const draft = draftRow.data?.draft;
  if (!detail || !draft) notFound();

  const allCategories = [...topCategories];
  await Promise.all(
    topCategories.map(async (tc) => {
      const subs = await getSubcategories(tc.id);
      allCategories.push(...subs);
    })
  );

  const product = buildDraftProduct(draft, detail, allCategories);

  return (
    <DarazPreview
      product={product}
      darazId={darazId}
      categories={allCategories}
      initialMessages={replyChain.map((m) => ({
        role: m.direction === "in" ? "admin" : "ai",
        text: m.body,
      }))}
    />
  );
}