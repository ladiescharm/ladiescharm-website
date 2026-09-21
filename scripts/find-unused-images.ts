/**
 * Print bucket images that are referenced by no table cell.
 * Run: `./node_modules/.bin/jiti scripts/find-unused-images.ts > unused-images.txt`
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function env(key: string): string | undefined {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const [k, ...rest] = line.split("=");
    if (k === key) return rest.join("=").trim();
  }
}

const url = env("NEXT_PUBLIC_SUPABASE_URL");
const key = env("SUPABASE_SECRET_KEY");
if (!url || !key) {
  console.error("Missing supabase credentials");
  process.exit(1);
}

const sb = createClient(url, key);
const BUCKET = "images";
const HOST_RE = /storage\/v1\/object\/public\/([^/"'<>\s,)]+)\/([^"'<>\s,)]+)/g;

function extractPaths(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(HOST_RE)) out.push(m[1] + "/" + m[2].split("?")[0]);
  return out;
}

function isTextCol(col: Record<string, unknown>): boolean {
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

async function listBucket(folder = ""): Promise<string[]> {
  const out: string[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await sb.storage
      .from(BUCKET)
      .list(folder, { limit: 1000, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const f of data) {
      const name = folder ? `${folder}/${f.name}` : f.name;
      if (f.id === null) out.push(...(await listBucket(name)));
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

async function referencedPaths(): Promise<Set<string>> {
  const refs = new Set<string>();
  const spec = (await (
    await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key!, Authorization: `Bearer ${key!}`, Accept: "application/openapi+json" },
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

async function main() {
  const [bucketFiles, referenced] = await Promise.all([listBucket(), referencedPaths()]);
  const unused = bucketFiles
    .filter((f) => !referenced.has(`${BUCKET}/${f}`) && !referenced.has(f))
    .sort();
  console.log(`Bucket files: ${bucketFiles.length}`);
  console.log(`Referenced paths: ${referenced.size}`);
  console.log(`Unused: ${unused.length}`);

  const keep = (f: string) =>
    f.startsWith("instagram-posts/") || f === "screenshot-2026-09-19_19-07-12.png";

  if (process.argv.includes("--delete")) {
    const doomed = unused.filter((f) => !keep(f));
    console.log(`Deleting ${doomed.length} files...`);
    const { error } = await sb.storage.from(BUCKET).remove(doomed);
    if (error) throw error;
    console.log(`Deleted: ${doomed.length} (kept ${unused.length - doomed.length})`);
    return;
  }

  for (const f of unused)
    console.log(sb.storage.from(BUCKET).getPublicUrl(f).data.publicUrl);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});