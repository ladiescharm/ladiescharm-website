import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchDarazProduct } from "@/lib/daraz";
import {
  buildWebsiteDraft,
  buildDraftProduct,
  newProductAskCaption,
  rewriteDarazDescriptions,
  sendWhatsAppImage,
  whatsappConfigured,
} from "@/lib/daraz-sync";
import { renderProductPreviewImage } from "@/lib/product-preview-image";

export const maxDuration = 60;

/**
 * Playground: fetch ONE live product from Daraz, run it through the same
 * first-turn AI rewrite (description/highlights/tags/category) the sync
 * uses, then fire the exact "new product found" WhatsApp ask — WITHOUT
 * touching the database. No daraz_ids draft, no daraz_messages record (so
 * admin replies to the test ask won't thread), no listing.
 */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminNumbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",").map((n) => n.trim().replace(/\D/g, "")).filter(Boolean);

  const body = await req.json().catch(() => ({}));
  const darazId = String(body?.darazId ?? "").replace(/\D/g, "");
  const sendAsk = body?.sendAsk !== false;
  if (!darazId) {
    return NextResponse.json({ error: "darazId is required" }, { status: 400 });
  }

  if (sendAsk && (!whatsappConfigured() || adminNumbers.length === 0)) {
    return NextResponse.json({ error: "WhatsApp bridge or ADMIN_NUMBERS not configured" }, { status: 500 });
  }

  try {
    const product = await fetchDarazProduct(darazId);
    // Website-shaped draft, then the same first-turn AI rewrite the real
    // sync does; on AI failure the rewrite map comes back empty and raw
    // Daraz data goes out instead.
    const draft = buildWebsiteDraft(product);
    const rewrite = (await rewriteDarazDescriptions({ [darazId]: product }, [darazId])).get(darazId);
    if (rewrite) Object.assign(draft, rewrite);
    const png = await renderProductPreviewImage({ darazId, summary: product, draft });
    const caption = newProductAskCaption(darazId, product);

    const results: Array<{ phone: string; ok: boolean; error?: string }> = [];
    if (sendAsk) {
      for (const number of adminNumbers) {
        try {
          await sendWhatsAppImage(number, png, caption);
          results.push({ phone: number, ok: true });
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          console.error(`[Playground Test Ask] send failed → ${number}:`, error);
          results.push({ phone: number, ok: false, error });
        }
      }
    }
    return NextResponse.json({
      summary: product,
      draft,
      product,
      preview: buildDraftProduct(draft, product),
      results,
    });
  } catch (err) {
    console.error(`[Playground Test Ask] Failed for ${darazId}:`, err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Test ask failed" },
      { status: 502 }
    );
  }
}
