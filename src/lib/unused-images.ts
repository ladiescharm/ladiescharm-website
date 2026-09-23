import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "images";
const HOST_RE = /storage\/v1\/object\/public\/([^/"'<>\s,)]+)\/([^"'<>\s,)]+)/g;

export function extractPaths(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(HOST_RE)) out.push(m[1] + "/" + m[2].split("?")[0]);
  return out;
}

export function isTextCol(col: Record<string, unknown>): boolean {
  const type = col.type as string;
  return (
    type === "string" ||
    type === "object" ||
    type === "array" ||
    type === "integer" ||
    type === "number" ||
    type === "boolean" ||
    (col.format as string) === "uuid" ||
    col.format === undefined
  );
}

async function listBucketContents(sb: SupabaseClient, folder = ""): Promise<string[]> {
  const out: string[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await sb.storage.from(BUCKET).list(folder, { limit: 1000, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const f of data) {
      const name = folder ? `${folder}/${f.name}` : f.name;
      if (f.id === null) out.push(...(await listBucketContents(sb, name)));
      else out.push(name);
    }
    if (data.length < 1000) break;
    offset += data.length;
  }
  return out;
}

type Spec = {
  paths?: Record<string, unknown>;
  definitions?: Record<string, { properties?: Record<string, Record<string, unknown>> }>;
};

async function referencedPaths(sb: SupabaseClient, url: string, key: string): Promise<Set<string>> {
  const refs = new Set<string>();
  const spec = (await (
    await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/openapi+json" },
    })
  ).json()) as Spec;
  const tables = Object.keys(spec.paths ?? {})
    .map((p) => p.slice(1))
    .filter((t) => t && spec.definitions?.[t]);

  for (const table of tables) {
    const props = spec.definitions?.[table]?.properties ?? {};
    const cols = Object.entries(props)
      .filter(([, c]) => isTextCol(c as Record<string, unknown>))
      .map(([name]) => name);
    if (cols.length === 0) continue;
    let offset = 0;
    for (;;) {
      let query = sb.from(table).select(cols.join(","));
      for (const c of cols) query = query.order(c);
      const { data, error } = await query.range(offset, offset + 999);
      if (error) {
        console.warn(`skip ${table}: ${error.message}`);
        break;
      }
      for (const row of data ?? [])
        for (const p of extractPaths(JSON.stringify(row))) refs.add(p);
      if (!data?.length || data.length < 1000) break;
      offset += data.length; // ponytail: per-page loop, swap to cursor pagination if table >100k rows
    }
  }
  return refs;
}

export async function scanUnusedImages(sb: SupabaseClient, url: string, key: string) {
  const [bucketFiles, referenced] = await Promise.all([
    listBucketContents(sb),
    referencedPaths(sb, url, key),
  ]);
  const unused = bucketFiles
    .filter((f) => !referenced.has(`${BUCKET}/${f}`) && !referenced.has(f))
    .sort();
  return { bucketFiles, referencedCount: referenced.size, unused };
}