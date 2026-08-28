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
  },
  required: ["name", "slug", "category", "productDescription", "tags", "options", "productDefaults", "variants"],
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

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const result = await generateGeminiJson({
      systemPrompt: buildSystemPrompt(categoryNames),
      userPrompt: prompt,
      responseSchema: RESPONSE_SCHEMA,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(normalizeGeneratedProduct(result.data));
  } catch (error) {
    console.error("AI product generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the product" }, { status: 500 });
  }
}