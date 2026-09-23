/**
 * Print bucket images that are referenced by no table cell.
 * Run: `./node_modules/.bin/jiti scripts/find-unused-images.ts > unused-images.txt`
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { scanUnusedImages } from "../src/lib/unused-images";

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

async function main() {
  const { bucketFiles, referencedCount, unused } = await scanUnusedImages(sb, url!, key!);
  console.log(`Bucket files: ${bucketFiles.length}`);
  console.log(`Referenced paths: ${referencedCount}`);
  console.log(`Unused: ${unused.length}`);

  if (process.argv.includes("--delete")) {
    console.log(`Deleting ${unused.length} files...`);
    const { error } = await sb.storage.from("images").remove(unused);
    if (error) throw error;
    console.log(`Deleted: ${unused.length}`);
    return;
  }

  for (const f of unused) console.log(sb.storage.from("images").getPublicUrl(f).data.publicUrl);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});