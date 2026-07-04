import { NextRequest, NextResponse } from "next/server";
import type { OptionInput, VariantInput } from "@/app/admin/actions";
import { cookies } from "next/headers";

// If you already gate /api/admin/* via middleware, you can remove this block.
// Otherwise it stops unauthenticated requests from burning your Gemini quota.
import { createClient } from "@/utils/supabase/server";

const GEMINI_MODEL = process.env.GEMINI_API_MODEL;
if (!GEMINI_MODEL) {
  throw new Error("GEMINI_API_MODEL is not configured on the server");
}
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// ── JSON schema Gemini must follow ──────────────────────────────────────────

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    slug: { type: "string", description: "Lowercase kebab-case slug derived from the name" },
    category: { type: "string", description: "Best matching category name" },
    mainDescription: { type: "string", description: "One short sentence for product cards" },
    productDescription: { type: "string", description: "2-4 sentence detailed description" },
    highlights: {
      type: "array",
      items: { type: "string" },
      description: "Short plain-text bullet points, no HTML tags",
    },
    tags: { type: "array", items: { type: "string" } },
    isFeatured: { type: "boolean" },
    isNew: { type: "boolean" },
    options: {
      type: "array",
      description: "Variant option groups such as Color or Size. Empty if the product has no variants.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          values: {
            type: "array",
            items: {
              type: "object",
              properties: { value: { type: "string" } },
              required: ["value"],
            },
          },
        },
        required: ["name", "values"],
      },
    },
    productDefaults: {
      type: "object",
      description: "Only used when there are no variant option combinations",
      properties: {
        price: { type: "number" },
        specialPrice: { type: "number", nullable: true },
        weight: { type: "number", nullable: true },
        length: { type: "number", nullable: true },
        width: { type: "number", nullable: true },
        height: { type: "number", nullable: true },
        stock: { type: "number" },
        sku: { type: "string" },
      },
      required: ["price", "stock", "sku"],
    },
    variants: {
      type: "array",
      description: "One entry per option combination. Empty if options is empty.",
      items: {
        type: "object",
        properties: {
          optionValues: {
            type: "array",
            items: {
              type: "object",
              properties: { name: { type: "string" }, value: { type: "string" } },
              required: ["name", "value"],
            },
          },
          price: { type: "number" },
          specialPrice: { type: "number", nullable: true },
          weight: { type: "number", nullable: true },
          length: { type: "number", nullable: true },
          width: { type: "number", nullable: true },
          height: { type: "number", nullable: true },
          stock: { type: "number" },
          sku: { type: "string" },
        },
        required: ["optionValues", "price", "stock", "sku"],
      },
    },
  },
  required: ["name", "slug", "category", "mainDescription", "productDescription", "tags", "options", "productDefaults", "variants"],
};

function buildSystemPrompt(categoryNames: string[]) {
  return [
    "You are helping populate a product-entry form for Ladies Charm, a jewelry, beads and findings store based in Lahore, Pakistan.",
    "Given a short description from the store owner, generate complete, realistic product data as JSON matching the provided schema.",
    "Rules:",
    "- Prices are in PKR, as plain numbers with no currency symbol or commas.",
    "- slug must be lowercase kebab-case, derived from name.",
    categoryNames.length
      ? `- category must be exactly one of these existing categories: ${categoryNames.join(", ")}. Pick the closest match.`
      : "- category should be a short, sensible category name.",
    "- If the request describes variant options (e.g. color, size), fill options and generate one entry in variants for every combination, each with its own price/stock/sku.",
    "- If no variant options are described, leave options and variants as empty arrays and put the single set of values in productDefaults instead.",
    "- sku should be short, uppercase, and unique per variant (append the option values as a suffix).",
    "- highlights must be short plain-text bullet points, no HTML.",
    "- Never invent image URLs — leave images for the store owner to upload manually.",
  ].join("\n");
}

// ── Normalize Gemini's output into the shape ProductForm expects ───────────

function normalizeGeneratedProduct(parsed: any) {
  const options: OptionInput[] = Array.isArray(parsed?.options)
    ? parsed.options
        .filter((opt: any) => opt?.name)
        .map((opt: any) => ({
          name: String(opt.name),
          hasImages: false,
          values: Array.isArray(opt.values)
            ? opt.values
                .filter((v: any) => v?.value)
                .map((v: any) => ({ value: String(v.value), imageUrls: [] as string[] }))
            : [],
        }))
    : [];

  const variants: VariantInput[] = Array.isArray(parsed?.variants)
    ? parsed.variants.map((variant: any) => {
        const optionValues: Record<string, string> = {};
        if (Array.isArray(variant?.optionValues)) {
          variant.optionValues.forEach((pair: any) => {
            if (pair?.name) optionValues[String(pair.name)] = String(pair.value ?? "");
          });
        }
        return {
          optionValues,
          price: Number(variant?.price) || 0,
          specialPrice: variant?.specialPrice == null ? null : Number(variant.specialPrice),
          weight: variant?.weight == null ? null : Number(variant.weight),
          length: variant?.length == null ? null : Number(variant.length),
          width: variant?.width == null ? null : Number(variant.width),
          height: variant?.height == null ? null : Number(variant.height),
          stock: Number(variant?.stock) || 0,
          sku: String(variant?.sku ?? ""),
        };
      })
    : [];

  return {
    name: String(parsed?.name ?? ""),
    slug: String(parsed?.slug ?? ""),
    category: String(parsed?.category ?? ""),
    mainDescription: String(parsed?.mainDescription ?? ""),
    productDescription: String(parsed?.productDescription ?? ""),
    highlights: Array.isArray(parsed?.highlights) ? parsed.highlights.map(String) : [],
    tags: Array.isArray(parsed?.tags) ? parsed.tags.map(String) : [],
    isFeatured: Boolean(parsed?.isFeatured),
    isNew: Boolean(parsed?.isNew),
    productImages: [] as string[], // AI never invents URLs — left for manual upload
    productDefaults: {
      price: parsed?.productDefaults?.price != null ? Number(parsed.productDefaults.price) : undefined,
      specialPrice: parsed?.productDefaults?.specialPrice != null ? Number(parsed.productDefaults.specialPrice) : null,
      weight: parsed?.productDefaults?.weight != null ? Number(parsed.productDefaults.weight) : undefined,
      length: parsed?.productDefaults?.length != null ? Number(parsed.productDefaults.length) : undefined,
      width: parsed?.productDefaults?.width != null ? Number(parsed.productDefaults.width) : undefined,
      height: parsed?.productDefaults?.height != null ? Number(parsed.productDefaults.height) : undefined,
      stock: parsed?.productDefaults?.stock != null ? Number(parsed.productDefaults.stock) : undefined,
      sku: String(parsed?.productDefaults?.sku ?? ""),
    },
    options,
    variants,
  };
}

// ── Route handler ────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured on the server" }, { status: 500 });
    }

    const body = await req.json().catch(() => null);
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const categoryNames: string[] = Array.isArray(body?.categories) ? body.categories.filter((c: unknown) => typeof c === "string") : [];

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const geminiResponse = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt(categoryNames) }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.4,
        },
      }),
    });

    if (!geminiResponse.ok) {
      const errText = await geminiResponse.text();
      console.error("Gemini API error:", errText);
      return NextResponse.json({ error: "Failed to generate product details from Gemini" }, { status: 502 });
    }

    const geminiData = await geminiResponse.json();
    const rawText: string | undefined = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return NextResponse.json({ error: "Gemini returned an empty response" }, { status: 502 });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Gemini returned invalid JSON" }, { status: 502 });
    }

    return NextResponse.json(normalizeGeneratedProduct(parsed));
  } catch (error) {
    console.error("AI product generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the product" }, { status: 500 });
  }
}