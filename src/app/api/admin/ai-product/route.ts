import { NextRequest, NextResponse } from "next/server";
import type { OptionInput, VariantInput } from "@/app/admin/products/actions";
import { requireAuthenticatedUser, generateGeminiJson } from "@/lib/ai/gemini";
import { buildVariantSkuFromCombo, generateSkuFromTitle } from "@/lib/sku";
import { DESCRIPTION_RULES, HIGHLIGHTS_RULES } from "@/lib/ai/listing-rules";

// ── JSON schema Gemini must follow ──────────────────────────────────────────

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    slug: { type: "string", description: "Lowercase kebab-case slug derived from the name" },
    category: { type: "string", description: "Best matching category name" },
    productDescription: { type: "string", description: "2-4 sentence detailed description" },
    highlights: {
      type: "array",
      items: { type: "string" },
      description: "Short plain-text bullet points, no HTML tags",
    },
    tags: { type: "array", items: { type: "string" } },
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
      },
      required: ["price", "stock"],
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
        },
        required: ["optionValues", "price", "stock"],
      },
    },
    message: { type: "string", description: "A short 1-3 sentence reply to the admin describing what changed or summarising the generated product." },
  },
  required: ["name", "slug", "category", "productDescription", "tags", "options", "productDefaults", "variants", "message"],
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
    "- If the request describes variant options (e.g. color, size), fill options and generate one entry in variants for every combination, each with its own price/stock.",
    "- If no variant options are described, leave options and variants as empty arrays and put the single set of values in productDefaults instead.",
    "- highlights must be short plain-text bullet points, no HTML.",
    "- Never invent image URLs — leave images for the store owner to upload manually.",
    "",
    "PRODUCT DESCRIPTION RULES:",
    DESCRIPTION_RULES,
    "",
    "HIGHLIGHTS / SPECIFICATIONS RULES:",
    HIGHLIGHTS_RULES,
  ].join("\n");
}

function buildEditSystemPrompt(
  currentProduct: Record<string, unknown>,
  categoryNames: string[],
  transcript: string,
) {
  return [
    "You are the product-listing assistant for Ladies Charm, a jewelry, beads and findings store based in Lahore, Pakistan.",
    "The admin is editing a product through a conversational chat panel next to the form.",
    "You receive the COMPLETE current product state and a new admin message.",
    "",
    "CURRENT PRODUCT STATE (JSON):",
    JSON.stringify(currentProduct),
    "",
    "WEBSITE CATEGORIES:",
    categoryNames.length ? categoryNames.join(", ") : "(none loaded)",
    "",
    "TURN RULES:",
    "- Apply EXACTLY every change the admin requests to ANY field — name, description, highlights, tags, category, price, stock, variant prices/stock/skus, options, variants.",
    "- Fields the admin did NOT mention keep their CURRENT values exactly.",
    "- ALWAYS return the COMPLETE updated product in the same JSON shape — never a partial diff.",
    "- Never invent image URLs — leave product_images and variant images unchanged (the admin uploads manually).",
    "- Prices are in PKR as plain numbers.",
    "- 'message' should be a short 1-2 sentence reply: what you changed (or confirmation that nothing needed changing). Do NOT paste the product listing into the message.",
    "",
    "CONVERSATION SO FAR:",
    transcript || "(first message)",
    "",
    "NEWEST ADMIN MESSAGE:",
    currentProduct ? "Apply the changes described above." : "",
    "",
    "PRODUCT DESCRIPTION RULES:",
    DESCRIPTION_RULES,
    "",
    "HIGHLIGHTS / SPECIFICATIONS RULES:",
    HIGHLIGHTS_RULES,
  ].join("\n");
}

// ── Normalize Gemini's output into the shape ProductForm expects ───────────

/* eslint-disable @typescript-eslint/no-explicit-any -- Gemini output is untyped until normalized */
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
                .map((v: any) => ({ value: String(v.value) }))
            : [],
        }))
    : [];

  const baseSku = generateSkuFromTitle(String(parsed?.name ?? ""));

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
          sku: buildVariantSkuFromCombo(optionValues, baseSku),
        };
      })
    : [];

  return {
    name: String(parsed?.name ?? ""),
    slug: String(parsed?.slug ?? ""),
    category: String(parsed?.category ?? ""),
    productDescription: String(parsed?.productDescription ?? ""),
    highlights: Array.isArray(parsed?.highlights) ? parsed.highlights.map(String) : [],
    tags: Array.isArray(parsed?.tags) ? parsed.tags.map(String) : [],
    productImages: [] as string[], // AI never invents URLs — left for manual upload
    productDefaults: {
      price: parsed?.productDefaults?.price != null ? Number(parsed.productDefaults.price) : undefined,
      specialPrice: parsed?.productDefaults?.specialPrice != null ? Number(parsed.productDefaults.specialPrice) : null,
      weight: parsed?.productDefaults?.weight != null ? Number(parsed.productDefaults.weight) : undefined,
      length: parsed?.productDefaults?.length != null ? Number(parsed.productDefaults.length) : undefined,
      width: parsed?.productDefaults?.width != null ? Number(parsed.productDefaults.width) : undefined,
      height: parsed?.productDefaults?.height != null ? Number(parsed.productDefaults.height) : undefined,
      stock: parsed?.productDefaults?.stock != null ? Number(parsed.productDefaults.stock) : undefined,
      sku: baseSku,
    },
    options,
    variants,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ── Route handler ────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const { user, error: authError, status: authStatus } = await requireAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: authError }, { status: authStatus });
    }

    const body = await req.json().catch(() => null);
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const categoryNames: string[] = Array.isArray(body?.categories) ? body.categories.filter((c: unknown) => typeof c === "string") : [];
    const currentProduct: Record<string, unknown> | null = body?.currentProduct && typeof body.currentProduct === "object" ? body.currentProduct : null;
    const messages: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(body?.messages) ? body.messages : [];

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const systemPrompt = currentProduct
      ? buildEditSystemPrompt(currentProduct, categoryNames, messages.map(m => `${m.role === "user" ? "Admin" : "AI"}: ${m.content}`).join("\n"))
      : buildSystemPrompt(categoryNames);

    const result = await generateGeminiJson({
      systemPrompt,
      userPrompt: prompt,
      responseSchema: RESPONSE_SCHEMA,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const normalized = normalizeGeneratedProduct(result.data);

    // Edit flow: preserve images and hasImages from the current product,
    // since the AI cannot invent image URLs.
    if (currentProduct) {
      normalized.productImages = Array.isArray(currentProduct.productImages)
        ? (currentProduct.productImages as string[])
        : [];
      const currentHasImages = new Map(
        (Array.isArray(currentProduct.options) ? currentProduct.options : [])
          .filter((o: unknown) => o && typeof o === "object")
          .map((o: Record<string, unknown>) => [String(o.name ?? ""), Boolean(o.hasImages)])
      );
      normalized.options = normalized.options.map(opt => ({
        ...opt,
        hasImages: currentHasImages.get(opt.name) ?? false,
      }));
    }

    return NextResponse.json({
      ...normalized,
      message: String((result.data as Record<string, unknown>)?.message ?? ""),
    });
  } catch (error) {
    console.error("AI product generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the product" }, { status: 500 });
  }
}