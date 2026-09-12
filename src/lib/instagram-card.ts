import { ImageResponse } from "next/og";
import QRCodeStyling from "qr-code-styling";
import { JSDOM } from "jsdom";
import { createAdminClient } from "@/utils/supabase/admin";
import { InstagramCard, IVORY, VELVET } from "@/app/api/admin/products/[id]/instagram-card/card";
import { formatPrice } from "@/lib/utils";

export const INSTAGRAM_API = "https://graph.facebook.com/v26.0";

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
export function cleanText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface InstagramCardProduct {
  id: number;
  name: string;
  slug: string;
  price: number | null;
  special_price: number | null;
  product_description: string | null;
}

const PRODUCT_SELECT = `
  id, name, slug, price, special_price, product_description,
  product_variants ( id ),
  product_options ( id, name, product_option_values ( value ) ),
  product_images ( image_url, sort_order )
`;

/** Renders the 1080×1350 Instagram card for a product to a PNG buffer, and
 * returns the product data too so callers can build a caption without a
 * second query. Shared by the download route and the publish action. */
export async function renderInstagramCardPng(
  productId: number
): Promise<{ png: Buffer; product: InstagramCardProduct }> {
  const admin = createAdminClient();

  const { data: product, error } = await admin
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("id", productId)
    .order("sort_order", { foreignTable: "product_images" })
    .single();

  if (error || !product) throw new Error("Product not found");

  const imageUrl = (product.product_images?.[0]?.image_url as string | undefined) ?? null;
  const productUrl = `${BASE_URL}/product/id/${product.id}`;

  const variants = (product.product_variants ?? []) as { id: number }[];
  const optionGroups = (product.product_options ?? []) as {
    id: number;
    name: string;
    product_option_values?: { value: string }[];
  }[];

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

  const res = new ImageResponse(card, { width: 1080, height: 1350, fonts });
  const png = Buffer.from(await res.arrayBuffer());

  return {
    png,
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      price: product.price,
      special_price: product.special_price,
      product_description: product.product_description,
    },
  };
}

/** Instagram caption for a product: title, short description, price, shop link. */
export function buildInstagramCaption(product: InstagramCardProduct): string {
  const price = product.special_price ?? product.price;
  const description = cleanText(product.product_description).slice(0, 160);
  const parts: (string | null)[] = [product.name.trim()];
  if (description) parts.push("", description);
  if (price != null) {
    parts.push("", `Price: ${formatPrice(price)}`);
  }
  parts.push("", `Shop online: ${BASE_URL}/product/${product.slug}`, "Ladies Charm · @ladies_charm__");
  return parts.filter((p): p is string => Boolean(p)).join("\n");
}