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
// Antique-gold accent, used sparingly for the charm-chain divider — a nod
// to the brand name (a chain of small charms with one pendant at centre).
const GOLD = "#C9A961";
// Deep velvet wine for the QR modules — darker than ROSE so it stays
// scannable, still unmistakably on-brand.
const VELVET = "#8B3A62";

// Light (white/cream) transparent wordmark — always placed on a solid ROSE
// chip below so it actually shows up against light photos/backgrounds.
const LOGO_URL = "https://ladiescharm.com/logo-light-transparent.png";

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

/** Styled QR as an inline SVG — velvet rounded modules + clean finder eyes.
 * qr-code-styling is canvas/DOM-only, so this route (satori, no DOM) renders
 * the styled look straight from the `qrcode` bit matrix instead. */
function styledQrSvg(text: string, dark: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const cell = 8;
  const pad = cell;
  const dim = n * cell + pad * 2;
  const isEye = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8);

  const body: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c) || isEye(r, c)) continue;
      const x = pad + c * cell;
      const y = pad + r * cell;
      body.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${cell * 0.4}"/>`);
    }
  }

  const eyes: string[] = [];
  for (const [r0, c0] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ]) {
    const ox = pad + c0 * cell;
    const oy = pad + r0 * cell;
    const s = cell;
    eyes.push(
      `<rect x="${ox}" y="${oy}" width="${7 * s}" height="${7 * s}" rx="${2 * s}"/>`,
      `<rect x="${ox + s}" y="${oy + s}" width="${5 * s}" height="${5 * s}" rx="${s}" fill="#FFF"/>`,
      `<rect x="${ox + 2 * s}" y="${oy + 2 * s}" width="${3 * s}" height="${3 * s}" rx="${s}"/>`
    );
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}">` +
    `<rect width="100%" height="100%" fill="${IVORY}"/>` +
    `<g fill="${dark}">${body.join("")}${eyes.join("")}</g>` +
    `</svg>`
  );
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

  // Styled QR → base64 inline SVG, so satori can embed it (no network fetch).
  const qrSvg = styledQrSvg(productUrl, VELVET);
  const qrDataUrl = `data:image/svg+xml;base64,${Buffer.from(qrSvg).toString("base64")}`;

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

  const imageTile = (
    <div
      style={{
        position: "relative", display: "flex", width: 1032, height: 460, borderRadius: 44,
      }}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          style={{ width: 1032, height: 460, objectFit: "cover", borderRadius: 44 }}
          alt=""
        />
      ) : (
        <div
          style={{
            width: 1032, height: 460, display: "flex", alignItems: "center", justifyContent: "center",
            borderRadius: 44,
            background: `linear-gradient(135deg, ${ROSE}, ${CHARCOAL})`,
          }}
        >
          <div style={{ color: IVORY, fontSize: 88, fontFamily: serif, fontStyle: "italic" }}>Ladies Charm</div>
        </div>
      )}
      {/* QR code, centered on the photo */}
      <div
        style={{
          position: "absolute", bottom: -144, left: "50%", transform: "translateX(-50%)",
          width: 288, height: 288,
          display: "flex", alignItems: "center", justifyContent: "center",
          backgroundColor: IVORY, borderRadius: 40, padding: 20,
          boxShadow: "0 24px 48px rgba(45,42,46,0.22)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} style={{ width: 248, height: 248 }} alt="QR" />
      </div>
    </div>
  );

  const card = (
    <div
      style={{
        position: "relative",
        width: 1080, height: 1350, display: "flex", flexDirection: "column", alignItems: "center",
        paddingTop: 28,
        background: `linear-gradient(165deg, ${BLUSH}, ${CHAMPAGNE} 55%, ${IVORY})`,
      }}
    >
      {/* decorative corner blobs — bookend the composition top-right / bottom-left */}
      <div
        style={{
          position: "absolute", right: -100, top: -120, width: 420, height: 420, borderRadius: 9999,
          background: "rgba(212,114,140,0.14)",
        }}
      />
      <div
        style={{
          position: "absolute", left: -120, bottom: -140, width: 380, height: 380, borderRadius: 9999,
          background: "rgba(201,169,97,0.12)",
        }}
      />

      {/* photo */}
      {imageTile}

      {/* text block below the photo */}
      <div
        style={{
          display: "flex", flexDirection: "column", alignItems: "center",
          marginTop: 180, paddingLeft: 64, paddingRight: 64,
        }}
      >
        {/* brand lockup — logo mark sits directly above the "LADIES CHARM" wordmark, on a
            solid rose badge so the light/white logo reads clearly */}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO_URL} style={{ width: 130, height: 130, objectFit: "contain" }} alt="" />
        <div style={{ fontSize: 24, letterSpacing: 8, fontWeight: 700, color: ROSE, fontFamily: sansSemi, marginTop: 10 }}>
          LADIES CHARM
        </div>
        <div
          style={{
            fontSize: 44, lineHeight: 1.27, textAlign: "center", color: CHARCOAL,
            fontFamily: serif, fontWeight: 700, marginTop: 18,
            fontVariantNumeric: "lining-nums",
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
        {/* charm-chain divider — signature element: a little bracelet of
            beads with one solid pendant charm at the centre */}
        <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 }}>
          {[10, 14, 18, 22, 18, 14, 10].map((size, i) => (
            <div
              key={i}
              style={{
                width: size, height: size, borderRadius: 9999,
                backgroundColor: i === 3 ? ROSE : "transparent",
                border: `2.5px solid ${i === 3 ? ROSE : GOLD}`,
              }}
            />
          ))}
        </div>
        <div style={{ fontSize: 20, marginTop: 22, color: "rgba(45,42,46,0.72)", fontFamily: sansSemi, fontWeight: 500 }}>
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