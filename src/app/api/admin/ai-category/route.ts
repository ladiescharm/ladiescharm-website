import { NextRequest, NextResponse } from "next/server";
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

function normalizeGeneratedCategory(parsed: any) {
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
    const parentCategoryNames: string[] = Array.isArray(body?.parentCategories)
      ? body.parentCategories.filter((c: unknown) => typeof c === "string")
      : [];

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const geminiResponse = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt(parentCategoryNames) }] },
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
      return NextResponse.json({ error: "Failed to generate category details from Gemini" }, { status: 502 });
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

    return NextResponse.json(normalizeGeneratedCategory(parsed));
  } catch (error) {
    console.error("AI category generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the category" }, { status: 500 });
  }
}