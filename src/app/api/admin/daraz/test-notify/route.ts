import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import type { DarazProductSummary } from "@/lib/daraz";
import {
  renderAndSendNewProductAsk,
  whatsappConfigured,
} from "@/lib/daraz-sync";

/**
 * Playground test: sends ONE sample "new product found" WhatsApp message.
 * No Daraz API calls — uses built-in sample data, or the stored draft for a
 * daraz_id if one exists. Fires the same renderAndSendNewProductAsk the
 * sync uses.
 */

const SAMPLE: DarazProductSummary = {
  item_id: "646870191",
  name_en: "10/15 pcs Yellow Faceted Crystal Drop Tussle Beads — DIY Jewelry & Craft (SAMPLE)",
  description_en:
    "Add a touch of vibrant elegance to your projects with these Yellow Faceted Crystal Drop Tussle Beads. Each teardrop-shaped bead features a faceted surface that catches and reflects light.\n\nMade from durable acrylic with a glossy finish. Ideal for necklaces, earrings, keychains, or décor accents like chandeliers and dreamcatchers.\n\nPlease note:\n1. Size may vary by 1-3mm due to manual measurement.\n2. Actual color may differ slightly from photos due to lighting.",
  short_description_en: null,
  brand: "No Brand",
  category_id: 4,
  status: "active",
  price: 400,
  special_price: 298,
  stock: 12,
  sku: "LARGE-TUSSLE-LONG-TUSSLES-15-PCS",
  images: [
    "https://static-01.daraz.pk/p/20970d8446233bf35fa7f21753b02b1e.jpg",
    "https://static-01.daraz.pk/p/5e2f9ca7028bd5d6b1dba43afedc4953.jpg",
    "https://static-01.daraz.pk/p/7441ae0e14fd73aec3f12fd0a45c704b.jpg",
  ],
};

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
  if (!whatsappConfigured() || adminNumbers.length === 0) {
    return NextResponse.json({ error: "WhatsApp bridge or ADMIN_NUMBERS not configured" }, { status: 500 });
  }

  const body = await req.json().catch(() => ({}));
  const requested = body?.darazId ? String(body.darazId).replace(/\D/g, "") : null;

  // Prefer a stored draft when a real daraz_id is given; otherwise sample data.
  let summary = SAMPLE;
  let darazId = "SAMPLE";
  if (requested) {
    const admin = createAdminClient();
    const { data: row } = await admin
      .from("daraz_ids")
      .select("draft")
      .eq("daraz_id", Number(requested))
      .maybeSingle<{ draft: Partial<DarazProductSummary> | null }>();
    if (row?.draft) {
      darazId = requested;
      summary = { ...SAMPLE, ...row.draft, item_id: requested } as DarazProductSummary;
    }
  }

  try {
    const results = await renderAndSendNewProductAsk(darazId, summary, adminNumbers);
    return NextResponse.json({ darazId, sample: darazId === "SAMPLE", sent_to: adminNumbers, results });
  } catch (err) {
    console.error("[Daraz Test Notify] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Test notify failed" },
      { status: 502 }
    );
  }
}
