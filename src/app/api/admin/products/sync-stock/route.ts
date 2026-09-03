export const maxDuration = 60;

import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { syncListedProductStock } from "@/lib/daraz-sync";

function sseHeaders() {
  return new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
}

export async function POST() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const writer = controller;
      const encoder = new TextEncoder();

      const send = (event: Record<string, unknown>) => {
        writer.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        send({ type: "step_start", step: 0, message: "Fetching Daraz catalog..." });

        const result = await syncListedProductStock(undefined, ({ phase, done, total }) => {
          const messages = {
            catalog: `Fetching Daraz catalog: page ${done}${total ? `/${total}` : ""}`,
            compare: `Comparing stock: ${done}/${total}`,
            update: `Updating products: ${done}/${total}`,
          };
          // Catalog pages crawl 2→10%, compare 10→90%, updates 90→100%
          const progress =
            phase === "catalog"
              ? Math.round(2 + (total ? (done / total) * 8 : 0))
              : phase === "compare"
                ? Math.round(10 + (total ? (done / total) * 80 : 80))
                : total
                  ? Math.round(90 + (done / total) * 10)
                  : 100;
          send({ type: "step_progress", step: 0, progress, message: messages[phase] });
        });

        send({ type: "step_progress", step: 0, progress: 100, message: "Done" });
        send({
          type: "done",
          data: {
            checked: result.checked,
            updated: result.updated.length,
            not_in_catalog: result.not_in_catalog.length,
            updated_details: result.updated.slice(0, 10),
          },
        });
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Stock sync failed" });
      } finally {
        writer.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
