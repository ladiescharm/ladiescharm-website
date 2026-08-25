export const maxDuration = 60;

import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { generateSkuFromTitle } from "@/lib/sku";
import { fetchAllDarazProducts } from "@/lib/daraz";

function sseHeaders() {
  return new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
}

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  // "title" (default): regenerate via the local SKU maker.
  // "daraz": import the seller SKU from the linked Daraz listing.
  const source = req.nextUrl.searchParams.get("source") === "daraz" ? "daraz" : "title";

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        const admin = createAdminClient();

        let darazCatalog: Record<string, { sku: string | null }> = {};
        if (source === "daraz") {
          send({ type: "step_progress", step: 0, progress: 0, message: "Fetching Daraz catalog..." });
          darazCatalog = await fetchAllDarazProducts().then((c) => c.products);
        }

        const select = source === "daraz" ? "id, sku, daraz_id" : "id, name, sku";
        const { data: products, error } = await admin
          .from("products")
          .select(select)
          .order("id");

        if (error) throw error;

        const total = products?.length ?? 0;
        let updated = 0;
        let skipped = 0;
        const CHUNK = 50;

        type SkuRow = { id: number; sku: string | null; name?: string; daraz_id?: string | null };
        for (let i = 0; i < total; i += CHUNK) {
          const chunk = (products as SkuRow[]).slice(i, i + CHUNK);
          await Promise.all(
            chunk.map(async (product) => {
              let newSku: string | null;
              if (source === "daraz") {
                const darazId = product.daraz_id ?? null;
                const summary = darazId ? darazCatalog[String(darazId)] : undefined;
                newSku = summary?.sku ?? null;
                if (!newSku) skipped++;
              } else {
                newSku = generateSkuFromTitle(product.name ?? "");
              }
              if (newSku && newSku !== product.sku) {
                const { error: updateErr } = await admin
                  .from("products")
                  .update({ sku: newSku })
                  .eq("id", product.id);
                if (!updateErr) updated++;
              }
            })
          );
          send({
            type: "step_progress",
            step: 0,
            progress: Math.round(((i + chunk.length) / total) * 100),
            message: `Processed ${Math.min(i + CHUNK, total)}/${total} products, ${updated} updated${skipped > 0 ? `, ${skipped} without Daraz link` : ""}`,
          });
        }

        send({ type: "done", data: { total, updated, source, skipped } });
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "SKU recalculation failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
