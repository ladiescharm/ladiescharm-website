import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser, generateGeminiJson } from "@/lib/ai/gemini";

// ── JSON schema Gemini must follow ──────────────────────────────────────────

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    slug: { type: "string", description: "Lowercase kebab-case slug derived from the name" },
    description: { type: "string", description: "1-2 short sentences suitable for a category page" },
    parentCategory: {
      type: "string",
      description: "Best matching existing category name to nest this under, or an empty string for a top-level category",
    },
  },
  required: ["name", "slug", "description", "parentCategory"],
};

function buildSystemPrompt(parentCategoryNames: string[]) {
  return [
    "You are helping populate a category-entry form for Ladies Charm, a jewelry, beads and findings store based in Lahore, Pakistan.",
    "Given a short description from the store owner, generate a complete, realistic product category as JSON matching the provided schema.",
    "Rules:",
    "- slug must be lowercase kebab-case, derived from name.",
    "- description should be 1-2 short sentences suitable for a category page, no HTML.",
    parentCategoryNames.length
      ? `- parentCategory must be exactly one of these existing categories if the new category clearly belongs under one of them: ${parentCategoryNames.join(", ")}. Otherwise return an empty string for a top-level category.`
      : "- parentCategory should be an empty string, since there are no existing categories to nest under.",
    "- Never invent an image URL — leave the image for the store owner to upload manually.",
  ].join("\n");
}

// ── Normalize Gemini's output into the shape CategoryForm expects ──────────

function normalizeGeneratedCategory(parsed: Record<string, unknown>) {
  return {
    name: String(parsed?.name ?? ""),
    slug: String(parsed?.slug ?? ""),
    description: String(parsed?.description ?? ""),
    parentCategory: String(parsed?.parentCategory ?? ""),
  };
}

// ── Route handler ────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const { user, error: authError, status: authStatus } = await requireAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: authError }, { status: authStatus });
    }

    const body = await req.json().catch(() => null);
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const parentCategoryNames: string[] = Array.isArray(body?.parentCategories)
      ? body.parentCategories.filter((c: unknown) => typeof c === "string")
      : [];

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const result = await generateGeminiJson({
      systemPrompt: buildSystemPrompt(parentCategoryNames),
      userPrompt: prompt,
      responseSchema: RESPONSE_SCHEMA,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(normalizeGeneratedCategory(result.data as Record<string, unknown>));
  } catch (error) {
    console.error("AI category generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the category" }, { status: 500 });
  }
}