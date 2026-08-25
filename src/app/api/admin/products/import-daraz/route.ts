export const maxDuration = 60;

import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { fetchAllDarazProducts, type DarazProductSummary } from "@/lib/daraz";

const FIELD_BY_SOURCE: Record<string, (s: DarazProductSummary) => string | null> = {
  sku: (s) => s.sku,
  name: (s) => s.name_en,
  product_description: (s) => s.description_en,
  highlights: (s) => s.short_description_en,
};

/** Imports a single field from linked Daraz listings onto selected products.
 * Returns which product ids actually changed so the client can highlight. */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const ids = (body?.ids as number[] | undefined)?.map(Number).filter(Boolean) ?? [];
  const field = String(body?.field ?? "");
  if (ids.length === 0 || !FIELD_BY_SOURCE[field]) {
    return Response.json({ error: "Invalid ids or field" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: products, error } = await admin
      .from("products")
      .select("id, daraz_id")
      .in("id", ids);
    if (error) throw error;

    const catalog = await fetchAllDarazProducts().then((c) => c.products);

    const updatedIds: number[] = [];
    let skipped = 0;
    const pick = FIELD_BY_SOURCE[field];

    await Promise.all(
      products.map(async (p: { id: number; daraz_id: string | number | null }) => {
        if (p.daraz_id == null) {
          skipped++;
          return;
        }
        const summary = catalog[String(p.daraz_id)];
        const value = summary ? pick(summary) : null;
        if (!value) {
          skipped++;
          return;
        }
        // Strip HTML from Daraz descriptions/highlights
        const clean = value.replace(/<[^>]*>/g, "").trim();
        if (!clean) {
          skipped++;
          return;
        }
        const { error: updateErr } = await admin.from("products").update({ [field]: clean }).eq("id", p.id);
        if (!updateErr) updatedIds.push(p.id);
      })
    );

    return Response.json({ updatedIds, skipped });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Daraz import failed" },
      { status: 500 }
    );
  }
}
