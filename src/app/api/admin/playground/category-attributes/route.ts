import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  getDarazCategories,
  getDarazCategoryAttributes,
  type DarazCategoryAttribute,
} from "@/lib/daraz";

export const maxDuration = 120;

type CategoryMatch = {
  id: number;
  label: string;
  matchedKeywords: string[];
};

/** Words that carry no category signal (fillers, store descriptors, packaging). */
const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "for", "with", "in", "on", "to", "by", "at", "from",
  "ladies", "ladiescharm", "women", "womens", "girls", "for", "new", "latest", "premium",
  "fashion", "style", "stylish", "trendy", "hot", "sale", "special", "charm", "collection",
  "set", "combo", "pack", "packing", "quantity", "size", "free", "delivery", "pakistan",
  "handmade", "simple", "multi", "multiple", "colored", "colour", "color", "design", "beautiful",
]);

/** Derive candidate keywords from store product names: rank by descending
 * frequency so the common terms surface; the caller caps how many are used. */
async function extractKeywordsFromProducts(): Promise<{
  ranked: { keyword: string; count: number }[];
  sampled: number;
}> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("products").select("name");
  if (error) throw error;
  const counts = new Map<string, number>();
  for (const p of data ?? []) {
    for (const token of String(p.name ?? "").toLowerCase().split(/[^a-z0-9]+/)) {
      if (!token || token.length < 3 || STOPWORDS.has(token) || /^\d+$/.test(token)) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([keyword, count]) => ({ keyword, count }));
  return { ranked, sampled: data?.length ?? 0 };
}

/**
 * Match categories (leaf cat label words/tokens) against a product's keyword
 * tokens, then fetch each matched category's attribute schema and dump the
 * whole thing to docs/daraz-category-attributes.json so the mapping from
 * category → attributes can be reviewed/filled before posting.
 */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const rawKeywords = String(body?.keywords ?? "").trim();
  const fromProducts = body?.fromProducts === true;
  const limit = Math.min(Math.max(Number(body?.limit) || 30, 1), 80);
  const keywordLimit = Math.min(Math.max(Number(body?.keywordLimit) || 25, 1), 60);
  if (!rawKeywords && !fromProducts) {
    return NextResponse.json({ error: "keywords are required" }, { status: 400 });
  }
  let keywords = [...new Set(rawKeywords.split(/[,\s]+/).map((k) => k.trim().toLowerCase()).filter(Boolean))];
  let keywordCounts: { keyword: string; count: number }[] = [];
  let sampled = 0;
  if (fromProducts) {
    const extracted = await extractKeywordsFromProducts();
    keywordCounts = extracted.ranked;
    keywords = keywordCounts.slice(0, keywordLimit).map((k) => k.keyword);
    sampled = extracted.sampled;
    if (keywords.length === 0) {
      return NextResponse.json({
        categories: [],
        file: null,
        total: 0,
        keywords,
        keywordCounts,
        sampled,
        commonAttributes: [],
      });
    }
  }

  try {
    const categories = await getDarazCategories();

    const matches: CategoryMatch[] = [];
    for (const cat of categories) {
      const labelTokens = cat.label.toLowerCase().split(/[\s>&,'("-]+/).filter(Boolean);
      const hit = keywords.filter((kw) =>
        labelTokens.some((tok) => tok === kw || tok.startsWith(kw) || tok.includes(kw))
      );
      if (hit.length > 0) {
        matches.push({ id: cat.id, label: cat.label, matchedKeywords: hit });
      }
    }
    // Most relevant first: more keyword hits, then shorter (narrower) path.
    matches.sort(
      (a, b) =>
        b.matchedKeywords.length - a.matchedKeywords.length ||
        a.label.split(">").length - b.label.split(">").length
    );
    if (matches.length === 0) {
      return NextResponse.json({
        categories: [],
        file: null,
        total: 0,
        keywords,
        keywordCounts: keywordCounts.slice(0, 60),
        sampled,
        commonAttributes: [],
      });
    }

    const picked = matches.slice(0, limit);

    // Attribute fetch pool: 4 concurrent calls each.
    const results: Record<string, DarazCategoryAttribute[]> = {};
    let cursor = 0;
    async function worker() {
      while (cursor < picked.length) {
        const cat = picked[cursor++];
        try {
          results[cat.id] = await getDarazCategoryAttributes(cat.id);
        } catch (err) {
          results[cat.id] = [];
          console.error(`[Playground category-attributes] ${cat.id} (${cat.label}):`, err);
        }
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));

    const categoriesOut = picked.map((cat) => {
      const attrs = results[cat.id] ?? [];
      return {
        id: cat.id,
        label: cat.label,
        matchedKeywords: cat.matchedKeywords,
        attributes: attrs.map((a) => ({
          name: a.name,
          label: a.label,
          input_type: a.input_type,
          is_mandatory: a.is_mandatory,
          is_sale_prop: a.is_sale_prop ?? 0,
          options: (a.options ?? []).map((o) => o.name ?? o.label ?? "").filter(Boolean),
        })),
      };
    });

    // Which attribute names recur across the matched categories.
    const attrAgg = new Map<string, { label: string; count: number; saleProp: number; mandatory: number }>();
    for (const cat of categoriesOut) {
      for (const a of cat.attributes) {
        const cur = attrAgg.get(a.name) ?? { label: a.label, count: 0, saleProp: 0, mandatory: 0 };
        cur.count += 1;
        if (a.is_sale_prop === 1) cur.saleProp += 1;
        if (a.is_mandatory === 1) cur.mandatory += 1;
        attrAgg.set(a.name, cur);
      }
    }
    const commonAttributes = [...attrAgg.entries()]
      .map(([name, v]) => ({ name, label: v.label, count: v.count, saleProp: v.saleProp, mandatory: v.mandatory }))
      .sort((a, b) => b.count - a.count);

    const payload = {
      generatedAt: new Date().toISOString(),
      keywords,
      keywordCounts: keywordCounts.slice(0, 60),
      sampled,
      totalMatched: matches.length,
      commonAttributes: commonAttributes.slice(0, 60),
      categories: categoriesOut,
    };

    const dir = join(process.cwd(), "docs");
    const filePath = join(dir, "daraz-category-attributes.json");
    await mkdir(dir, { recursive: true });
    await writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");

    return NextResponse.json({ ...payload, file: `docs/daraz-category-attributes.json` });
  } catch (err) {
    console.error("[Playground category-attributes] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Category lookup failed" },
      { status: 502 }
    );
  }
}