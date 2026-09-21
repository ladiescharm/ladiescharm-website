import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { renderInstagramCardPng } from "@/lib/instagram-card";

// GET /api/admin/products/[id]/instagram-card
// Renders a 1080×1440 (3:4) Instagram card for a product: photo on top with
// the product QR code in the center, then variants + description below.
// Admin only (same gate as the other /api/admin/** routes).

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const productId = Number(id);
  if (!Number.isFinite(productId)) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  try {
    const { png, product } = await renderInstagramCardPng(productId);
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="instagram-card-${product.id}.png"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "Product not found") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    console.error("[InstagramCard] Failed to render card:", err);
    return NextResponse.json({ error: "Failed to generate card" }, { status: 500 });
  }
}