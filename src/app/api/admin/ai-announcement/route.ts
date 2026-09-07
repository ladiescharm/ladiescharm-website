import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser, generateGeminiJson } from "@/lib/ai/gemini";
import { ANNOUNCEMENT_ICON_KEYS, AnnouncementIconKey } from "@/lib/announcement";

// ── JSON schema Gemini must follow ──────────────────────────────────────────

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          icon: {
            type: "string",
            enum: ANNOUNCEMENT_ICON_KEYS,
            description: "Best matching icon for this item",
          },
          label: { type: "string", description: "Short lead-in text, e.g. 'Exhibition special —'" },
          highlight: { type: "string", description: "The bold, attention-grabbing value, e.g. 'Up to 50% Off'" },
          suffix: { type: "string", description: "Optional trailing text, e.g. 'on-site'. Empty string if not needed." },
        },
        required: ["icon", "label", "highlight", "suffix"],
      },
    },
    popupAlt: {
      type: "string",
      description: "One-sentence accessible alt text for a popup poster matching this same promotion, or an empty string",
    },
  },
  required: ["items", "popupAlt"],
};

function buildSystemPrompt() {
  return [
    "You are helping populate the scrolling announcement bar for Ladies Charm, a jewelry, beads and findings store based in Lahore, Pakistan.",
    "The announcement bar is a strip shown at the top of every storefront page. It loops through short items, each rendered roughly as: [icon] label highlight suffix.",
    "Given a short description of a sale, event, or promotion from the store owner, generate 2-4 punchy items as JSON matching the provided schema.",
    "Rules:",
    `- icon must be exactly one of: ${ANNOUNCEMENT_ICON_KEYS.join(", ")}.`,
    "- label is short lead-in text (a few words); highlight is the bold standout value (a date, discount, or offer); suffix is optional trailing text — use an empty string if not needed.",
    "- Keep everything brief — this scrolls past quickly, it is not a paragraph.",
    "- popupAlt is one sentence describing a matching popup poster image for screen readers — use an empty string if the prompt doesn't call for a poster.",
  ].join("\n");
}

// ── Normalize Gemini's output into the shape AnnouncementSettingsClient expects ─

function normalizeGeneratedAnnouncement(parsed: Record<string, unknown>) {
  const rawItems = Array.isArray(parsed?.items) ? (parsed.items as Record<string, unknown>[]) : [];
  return {
    items: rawItems
      .filter((i) => i && typeof i.label === "string" && i.label.trim())
      .map((i) => ({
        icon: ANNOUNCEMENT_ICON_KEYS.includes(i.icon as AnnouncementIconKey) ? (i.icon as AnnouncementIconKey) : "Sparkles",
        label: String(i.label ?? ""),
        highlight: String(i.highlight ?? ""),
        suffix: i.suffix ? String(i.suffix) : "",
      })),
    popupAlt: String(parsed?.popupAlt ?? ""),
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

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const result = await generateGeminiJson({
      systemPrompt: buildSystemPrompt(),
      userPrompt: prompt,
      responseSchema: RESPONSE_SCHEMA,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(normalizeGeneratedAnnouncement(result.data as Record<string, unknown>));
  } catch (error) {
    console.error("AI announcement generation failed:", error);
    return NextResponse.json({ error: "Something went wrong generating the announcement bar" }, { status: 500 });
  }
}
