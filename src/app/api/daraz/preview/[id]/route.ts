import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getDarazProductDetail } from "@/lib/daraz-sync";
import { fetchAllDarazProducts } from "@/lib/daraz";
import { renderProductPreviewHtml } from "@/lib/product-preview";

/**
 * GET /api/daraz/preview/<daraz_id>?token=<WHATSAPP_WEBHOOK_SECRET>
 *
 * Renders the AI's current listing draft for a Daraz product as a
 * website-styled HTML document. The WhatsApp bridge downloads this URL to
 * attach the draft file to its messages, so the token doubles as access
 * control (required when WHATSAPP_WEBHOOK_SECRET is set).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const secret = process.env.WHATSAPP_WEBHOOK_SECRET;
  if (
    secret &&
    req.nextUrl.searchParams.get("token") !== secret &&
    req.headers.get("x-webhook-secret") !== secret
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const darazId = String(Number(id));
  if (darazId === "NaN") {
    return NextResponse.json({ error: "Invalid daraz id" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("daraz_ids")
    .select("draft")
    .eq("daraz_id", Number(darazId))
    .maybeSingle<{ draft: Record<string, unknown> | null }>();

  let summary = null;
  try {
    summary = await getDarazProductDetail(darazId);
  } catch {
    try {
      ({ products: { [darazId]: summary } } = await fetchAllDarazProducts());
    } catch {
      // fall through — render with whatever we have
    }
  }
  if (!row?.draft && !summary) {
    return NextResponse.json({ error: "No draft or catalog entry found" }, { status: 404 });
  }

  // Resolve category name for display when the AI supplied an id.
  let categoryName: string | null = null;
  const categoryId = (row?.draft?.category_id ?? null) as number | null;
  if (categoryId) {
    const { data: cat } = await admin
      .from("categories")
      .select("name")
      .eq("id", categoryId)
      .maybeSingle<{ name: string }>();
    categoryName = cat?.name ?? null;
  }

  const html = renderProductPreviewHtml({
    darazId,
    summary,
    draft: { ...row?.draft, category_name: categoryName },
  });

  return new NextResponse(html, {
    headers: {
      "Content-Type": "application/octet-stream; charset=utf-8",
      "Content-Disposition": `attachment; filename="daraz-draft-${darazId}.html"`,
      "Cache-Control": "no-store",
    },
  });
}
