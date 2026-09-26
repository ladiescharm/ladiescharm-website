import { ImageResponse } from "next/og";
import QRCodeStyling from "qr-code-styling";
import { JSDOM } from "jsdom";
import { createAdminClient } from "@/utils/supabase/admin";
import { InstagramCard, IVORY, VELVET } from "@/app/api/admin/products/[id]/instagram-card/card";
import { SITE_URL } from "./utils";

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
  product_description: string | null;
  tags?: string[];
}

const PRODUCT_SELECT = `
  id, name, slug, price, product_description,
  product_variants ( id ),
  product_options ( id, name, product_option_values ( value ) ),
  product_images ( image_url, sort_order )
`;

/** Renders the 1080×1440 (3:4) Instagram card for a product to a PNG buffer, and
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
  const productUrl = `${SITE_URL}/product/id/${product.id}`;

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

  const res = new ImageResponse(card, { width: 1080, height: 1440, fonts });
  const png = Buffer.from(await res.arrayBuffer());

  return {
    png,
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      price: product.price,
      product_description: product.product_description,
    },
  };
}

/** Trims to `max` characters on a word boundary, adding an ellipsis when cut. */
function trimWords(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  // Only honour the word boundary if it doesn't gut the teaser.
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export interface InstagramCopy {
  /** Rewritten post body — no title, no hashtags, no links. */
  body: string;
  /** Hashtags without the leading `#`. */
  hashtags: string[];
}

const INSTAGRAM_COPY_SCHEMA = {
  type: "object",
  properties: {
    body: {
      type: "string",
      description:
        "The rewritten post body: 1 short hook line, then 1-2 short sentences about the piece. No hashtags, no links, no title.",
    },
    hashtags: {
      type: "array",
      items: { type: "string" },
      description:
        "5-10 Instagram hashtags WITHOUT the # sign. Mix broad and specific. No spaces, no punctuation, no brand names other than ladiescharm.",
    },
  },
  required: ["body", "hashtags"],
} as const;

/** One Gemini call returns both the rewritten caption body and the hashtag
 * set. Returns null on any failure so the caller falls back to the trimmed
 * description — the dialog must never block on the API. */
export async function aiInstagramCopy(
  product: InstagramCardProduct
): Promise<InstagramCopy | null> {
  const { generateGeminiJson } = await import("@/lib/ai/gemini");
  const description = cleanText(product.product_description);
  if (!description) return null;

  const result = await generateGeminiJson({
    systemPrompt: `You write Instagram captions for a small Pakistani jewelry brand (Ladies Charm) selling handcrafted beaded jewelry, bracelets and accessories.

Rules for "body":
- Rewrite the seller's product description into a punchy post body: one hook line, then 1-2 short sentences.
- Max 400 characters total. Short lines. No markdown, no emoji spam (at most one).
- Plain, warm, feminine, premium-but-casual English (the brand voice). Never invent materials, dimensions, or benefits that are not in the description.
- Never mention price, currency, discounts, shipping, or "DM us" — even though a price is given to you for context.

Rules for "hashtags":
- 5-10 tags, no "#", no spaces, CamelCase or lowercase. Mix broad (e.g. jewelry, handmadejewelry) with specific (beadedbracelet, pearlbracelet).
- Skip anything the description doesn't support.`,
    userPrompt: `Product name: ${product.name}\nPrice: ${product.price ?? "n/a"}\nSeller's tags: ${(product.tags ?? []).join(", ") || "none"}\n\nRaw description:\n${description}`,
    responseSchema: INSTAGRAM_COPY_SCHEMA,
    temperature: 0.7,
  });

  if (!result.ok) {
    console.error("Instagram copy generation failed:", result.error);
    return null;
  }
  const data = result.data as { body?: unknown; hashtags?: unknown };
  const body = typeof data.body === "string" ? data.body.trim() : "";
  const hashtags = Array.isArray(data.hashtags)
    ? data.hashtags
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.replace(/[#\s]+/g, "").trim())
        .filter(Boolean)
        .slice(0, 10)
    : [];
  if (!body) return null;
  return { body, hashtags };
}

/** Instagram caption for a product: title, the post body (AI-rewritten when
 * available, otherwise a trimmed teaser), hashtags, shop link. The teaser is
 * deliberately short — Instagram captions read as spam when the whole product
 * description rides along. */
export function buildInstagramCaption(
  product: InstagramCardProduct,
  copy?: InstagramCopy | null
): string {
  const description = copy?.body || trimWords(cleanText(product.product_description), 110);
  const parts: (string | null)[] = [product.name.trim()];
  if (description) parts.push("", description);
  const tags = (copy?.hashtags?.length ? copy.hashtags : product.tags ?? [])
    .filter(Boolean)
    .slice(0, 10)
    .map((t) => `#${t.replace(/^#+|\s+/g, "")}`);
  if (tags.length) parts.push("", tags.join(" "));
  parts.push("", `Shop online: ${SITE_URL}/product/${product.slug}`, "Ladies Charm · @ladies_charm__");
  return parts.filter((p): p is string => Boolean(p)).join("\n");
}