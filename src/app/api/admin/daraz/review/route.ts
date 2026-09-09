export const maxDuration = 60;

import { cookies } from "next/headers";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import {
  listProductOnSite,
  markDarazDecision,
  pngDataUrl,
  recordInboundMessage,
  recordMessage,
  removeProductFromSite,
  runWebAssistantTurn,
} from "@/lib/daraz-sync";

export async function POST(req: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    darazId?: string;
    message?: string;
  };
  const { action, darazId } = body;
  if (!darazId) return Response.json({ ok: false, error: "darazId is required" }, { status: 400 });

  const admin = createAdminClient();

  const record = async (text: string) => {
    await recordMessage({
      direction: "out", channel: "web", phone: "web",
      body: text, darazId, waMessageId: null,
    });
  };

  try {
    switch (action) {
      case "list": {
        const { data: row } = await admin
          .from("daraz_ids")
          .select("draft")
          .eq("daraz_id", Number(darazId))
          .maybeSingle<{ draft: Record<string, unknown> | null }>();
        if (!row?.draft) return Response.json({ ok: false, error: "No draft saved for this product" }, { status: 400 });
        const { id: productId, slug } = await listProductOnSite(darazId, row.draft);
        await record(`Listed ✅ — https://ladiescharm.com/product/${slug}`);
        return Response.json({ ok: true, listed: { id: productId, slug } });
      }

      case "discard": {
        await markDarazDecision(darazId, "discarded");
        await record("Discarded — won't be listed.");
        return Response.json({ ok: true, discarded: true });
      }

      case "message": {
        await recordInboundMessage({
          channel: "web", phone: "web",
          body: String(body.message ?? "").trim(), darazId,
        });
        const res = await runWebAssistantTurn(darazId, String(body.message ?? "").trim());
        return Response.json({
          ok: true,
          message: res.message ?? "",
          draft: res.draft ?? null,
          product: res.product ?? null,
          previewPng: pngDataUrl(res.previewPng),
          listed: res.listed ?? null,
          discarded: res.discarded ?? false,
          error: res.error ?? null,
        });
      }

      case "remove": {
        const removed = await removeProductFromSite(darazId);
        await record(removed ? "Removed from the website." : "Removed tracking (was not listed).");
        return Response.json({ ok: true, removed });
      }

      case "keep":
        return Response.json({ ok: true, kept: true });

      default:
        return Response.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : "Review action failed" }, { status: 500 });
  }
}