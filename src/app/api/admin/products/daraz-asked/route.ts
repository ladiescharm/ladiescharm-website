export const maxDuration = 60;

import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getAllKnownDarazIds, getWebAskedCard, pngDataUrl } from "@/lib/daraz-sync";
import type { Product } from "@/lib/types";

interface AskedCard {
  darazId: string;
  message?: string;
  previewPng?: string | null;
  status: string;
  product?: Product | null;
}

/** Load every product still awaiting a decision so New Findings has context on popup open. */
export async function GET() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const allKnown = await getAllKnownDarazIds();
  const askedIds = [...allKnown.entries()]
    .filter(([, status]) => status === "asked")
    .map(([id]) => id);

  const cards: AskedCard[] = [];
  for (const darazId of askedIds) {
    const existing = await getWebAskedCard(darazId);
    if (!existing) continue;
    cards.push({ darazId, message: "", previewPng: pngDataUrl(existing.previewPng), status: "asked", product: existing.product });
  }
  return Response.json({ ok: true, cards });
}