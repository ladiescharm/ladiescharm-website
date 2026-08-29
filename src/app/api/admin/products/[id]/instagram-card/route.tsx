import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

// GET /api/admin/products/[id]/instagram-card
// Renders a 1080×1350 (4:5) Instagram card for a product: photo on top with
// the product QR code in the center, then variants + description below.
// Admin only (same gate as the other /api/admin/** routes).

const BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://ladiescharm.com";

// Brand colors from `.ulpi/design/DESIGN.md`
const ROSE = "#D4728C";
const BLUSH = "#F9E8E0";
const CHAMPAGNE = "#F5EBE0";
const IVORY = "#FFFBF7";
const CHARCOAL = "#2D2A2E";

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
  if (variantLines.length === 0 && variants.length > 0) {
    variantLines.push(`${variants.length} VARIANT${variants.length > 1 ? "S" : ""}`);
  }

  const description = cleanText(product.product_description);
  const variantSectionHeight = Math.min(variantLines.length, 3) * 40;

  // QR code → png → base64 data URL, so satori can embed it inline (no
  // network fetch + no CORS concerns with the store's image domains).
  const qrPng = await QRCode.toBuffer(productUrl, {
    type: "png",
    width: 520,
    margin: 1,
    color: { dark: CHARCOAL, light: "#FFFFFF" },
  });
  const qrDataUrl = `data:image/png;base64,${qrPng.toString("base64")}`;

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

  const serif = "Playfair Display";
  const sansSemi = "DM Sans";

  const imageTile = imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} style={{ width: 1032, height: 560, objectFit: "cover", borderRadius: 44 }} alt="" />
  ) : (
    <div
      style={{
        width: 1032, height: 560, borderRadius: 44, display: "flex", alignItems: "center", justifyContent: "center",
        background: `linear-gradient(135deg, ${ROSE}, ${CHARCOAL})`,
      }}
    >
      <div style={{ color: IVORY, fontSize: 88, fontFamily: serif, fontStyle: "italic" }}>Ladies Charm</div>
    </div>
  );

  const card = (
    <div
      style={{
        width: 1080, height: 1350, display: "flex", flexDirection: "column", alignItems: "center",
        paddingTop: 28,
        background: `linear-gradient(165deg, ${BLUSH}, ${CHAMPAGNE} 55%, ${IVORY})`,
      }}
    >
      {/* decorative corner blob */}
      <div
        style={{
          position: "absolute", right: -90, top: -110, width: 420, height: 420, borderRadius: 9999,
          background: "rgba(212,114,140,0.16)",
        }}
      />
      {/* photo */}
      {imageTile}
      {/* QR code, centered on the photo */}
      <div
        style={{
          position: "absolute", top: 164, left: 396,
          width: 288, height: 288,
          display: "flex", alignItems: "center", justifyContent: "center",
          backgroundColor: IVORY, borderRadius: 40, padding: 20,
          boxShadow: "0 24px 48px rgba(45,42,46,0.22)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} style={{ width: 248, height: 248 }} alt="QR" />
      </div>
      {/* text block below the photo */}
      <div
        style={{
          display: "flex", flexDirection: "column", alignItems: "center",
          marginTop: 210, paddingLeft: 64, paddingRight: 64,
        }}
      >
        <div style={{ fontSize: 24, letterSpacing: 8, fontWeight: 700, color: ROSE, fontFamily: sansSemi }}>LADIES CHARM</div>
        <div
          style={{
            fontSize: 44, lineHeight: 1.27, textAlign: "center", color: CHARCOAL,
            fontFamily: serif, fontWeight: 700, marginTop: 18,
            maxWidth: 920, maxHeight: 112, overflow: "hidden",
          }}
        >
          {product.name}
        </div>
        {variantLines.length > 0 && (
          <div
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              marginTop: 22, maxHeight: variantSectionHeight, overflow: "hidden",
            }}
          >
            {variantLines.map((line) => (
              <div key={line} style={{ fontSize: 26, fontWeight: 500, color: "rgba(45,42,46,0.72)", fontFamily: sansSemi, textAlign: "center" }}>
                {line}
              </div>
            ))}
          </div>
        )}
        {variantLines.length > 0 && (
          <div style={{ width: 72, height: 3, borderRadius: 2, backgroundColor: ROSE, marginTop: 24 }} />
        )}
        {description && (
          <div
            style={{
              fontSize: 26, lineHeight: 1.5, textAlign: "center", color: CHARCOAL,
              fontFamily: sansSemi, fontWeight: 500,
              marginTop: 20, maxWidth: 900, maxHeight: 117, overflow: "hidden",
            }}
          >
            {description}
          </div>
        )}
        <div style={{ fontSize: 20, marginTop: 24, color: "rgba(45,42,46,0.72)", fontFamily: sansSemi, fontWeight: 500 }}>
          Scan to shop · ladiescharm.com
        </div>
      </div>
    </div>
  );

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