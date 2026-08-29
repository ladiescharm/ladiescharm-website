import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ImageResponse } from "next/og";
import QRCodeStyling from "qr-code-styling";
import { JSDOM } from "jsdom";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { InstagramCard, IVORY, VELVET } from "./card";

// GET /api/admin/products/[id]/instagram-card
// Renders a 1080×1350 (4:5) Instagram card for a product: photo on top with
// the product QR code in the center, then variants + description below.
// Admin only (same gate as the other /api/admin/** routes).

const BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://ladiescharm.com";

/** Fetches the ttf file URL for a Google font family+weight using a curl
 * User-Agent so the css2 API returns TTF (not woff2). Falls back to null so
 * the card still renders with the built-in Geist font if the fetch fails. */
async function googleFontTtf(family: "Playfair+Display" | "DM+Sans", wght: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=${family}:wght@${wght}&display=swap`,
      { headers: { "User-Agent": "curl/7.68.0" } }
    ).then((r) => r.text());
    const url = css.match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)]*\.ttf)\)/)?.[1];
    if (!url) return null;
    const buf = await fetch(url).then((r) => r.arrayBuffer());
    return buf.byteLength > 0 ? buf : null;
  } catch {
    return null;
  }
}

/** product_description is plain-ish text, but strip any stray tags anyway so
 * the card can't render raw HTML. */
function cleanText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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

  const admin = createAdminClient();
  const { data: product, error } = await admin
    .from("products")
    .select(
      "id, name, product_description, product_variants ( id ), product_options ( id, name, product_option_values ( value ) ), product_images ( image_url, sort_order )"
    )
    .eq("id", productId)
    .order("sort_order", { foreignTable: "product_images" })
    .single();

  if (error || !product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const imageUrl = (product.product_images?.[0]?.image_url as string | undefined) ?? null;
  const productUrl = `${BASE_URL}/product/id/${product.id}`;

  const variants = (product.product_variants ?? []) as { id: number }[];
  const optionGroups = (product.product_options ?? []) as {
    id: number;
    name: string;
    product_option_values?: { value: string }[];
  }[];

  // One compact line per option group, e.g. "COLOR — Gold · Rose Gold".
  const variantLines = optionGroups
    .slice(0, 3)
    .map((g) => {
      const values = (g.product_option_values ?? []).map((v) => v.value).filter(Boolean).slice(0, 6);
      return values.length > 0 ? `${g.name.toUpperCase()} — ${values.join(" · ")}` : null;
    })
    .filter((l): l is string => Boolean(l));
  if (variantLines.length === 0 && variants.length > 1) {
    variantLines.push(`${variants.length} VARIANTS`);
  }

  const description = cleanText(product.product_description);
  const variantSectionHeight = Math.min(variantLines.length, 3) * 40;

  // Velvet styled QR → base64 inline SVG (qr-code-styling + jsdom, no canvas),
  // so satori can embed it directly.
  const qr = new QRCodeStyling({
    jsdom: JSDOM,
    width: 248,
    height: 248,
    type: "svg",
    data: productUrl,
    margin: 8,
    qrOptions: { errorCorrectionLevel: "M" },
    dotsOptions: { type: "extra-rounded", color: VELVET },
    cornersSquareOptions: { type: "extra-rounded", color: VELVET },
    backgroundOptions: { color: IVORY },
  });
  const qrSvg = (await qr.getRawData("svg")) as Buffer;
  const qrDataUrl = `data:image/svg+xml;base64,${qrSvg.toString("base64")}`;

  const [playfair, dmSans500, dmSans700] = await Promise.all([
    googleFontTtf("Playfair+Display", "700"),
    googleFontTtf("DM+Sans", "500"),
    googleFontTtf("DM+Sans", "700"),
  ]);
  const fonts = [
    playfair ? { name: "Playfair Display", data: playfair, weight: 700 as const } : null,
    dmSans500 ? { name: "DM Sans", data: dmSans500, weight: 500 as const } : null,
    dmSans700 ? { name: "DM Sans", data: dmSans700, weight: 700 as const } : null,
  ].filter((f): f is { name: string; data: ArrayBuffer; weight: 700 | 500 } => Boolean(f));

  const card = InstagramCard({
    imageUrl,
    qrDataUrl,
    productName: product.name,
    variantLines,
    variantSectionHeight,
    description,
    serif: "Playfair Display",
    sansSemi: "DM Sans",
  });

  try {
    const res = new ImageResponse(card, {
      width: 1080,
      height: 1350,
      fonts,
    });
    const png = Buffer.from(await res.arrayBuffer());
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="instagram-card-${product.id}.png"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[InstagramCard] Failed to render card:", err);
    return NextResponse.json({ error: "Failed to generate card" }, { status: 500 });
  }
}