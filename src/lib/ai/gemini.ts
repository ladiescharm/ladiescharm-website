/**
 * Central home for every admin AI-fill feature built on Gemini's
 * generateContent endpoint — today that's the category form
 * (api/admin/ai-category) and the product form (api/admin/ai-product), and
 * any future "describe it, let AI fill the form" feature under /admin
 * should route through here too instead of re-implementing this. Keeping
 * the model/env wiring, the admin auth gate, and the JSON-mode request/
 * response handling in one place means each route only supplies what's
 * actually different about it: its own response schema, system prompt, and
 * output normalizer.
 */

import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";

const GEMINI_MODEL = process.env.GEMINI_API_MODEL;
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export type AuthCheckResult =
  | { user: { id: string; email?: string | null }; error: null; status: null }
  | { user: null; error: string; status: number };

/**
 * Same "is anyone logged in" gate every ai-* route.ts used to duplicate —
 * stops unauthenticated requests from burning Gemini quota. (Doesn't check
 * ADMIN_EMAILS the way requireAdmin() does — these routes only ever run
 * behind admin-only forms, so a logged-in check is enough here. Remove
 * entirely if /api/admin/* is ever gated centrally via middleware.)
 */
export async function requireAuthenticatedUser(): Promise<AuthCheckResult> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, error: "Unauthorized", status: 401 };
  }
  return { user, error: null, status: null };
}

export interface GeminiJsonRequest {
  systemPrompt: string;
  userPrompt: string;
  responseSchema: object;
  temperature?: number;
}

export type GeminiJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; status: number };

/**
 * Calls Gemini's generateContent in strict JSON mode and returns either the
 * parsed object or a normalized error + HTTP status ready to hand straight
 * to NextResponse.json(). Every failure mode (missing key, non-2xx from
 * Gemini, empty candidate text, invalid JSON) is handled once, here —
 * callers only need to supply the prompt/schema that's specific to what
 * they're generating.
 */
export async function generateGeminiJson({
  systemPrompt,
  userPrompt,
  responseSchema,
  temperature = 0.4,
}: GeminiJsonRequest): Promise<GeminiJsonResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "GEMINI_API_KEY is not configured on the server", status: 500 };
  }
  if (!GEMINI_MODEL) {
    return { ok: false, error: "GEMINI_API_MODEL is not configured on the server", status: 500 };
  }

  const geminiResponse = await fetch(`${GEMINI_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
        temperature,
      },
    }),
  });

  if (!geminiResponse.ok) {
    const errText = await geminiResponse.text();
    console.error("Gemini API error:", errText);
    return { ok: false, error: "Failed to generate details from Gemini", status: 502 };
  }

  const geminiData = await geminiResponse.json();
  const rawText: string | undefined = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    return { ok: false, error: "Gemini returned an empty response", status: 502 };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, error: "Gemini returned invalid JSON", status: 502 };
  }
}
