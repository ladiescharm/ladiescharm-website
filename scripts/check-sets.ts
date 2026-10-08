import { readFileSync } from "node:fs";
import { buildProductSets, mainCategory, ensureProductSets, type Category } from "../src/lib/meta-catalog";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const { createClient } = await import("@supabase/supabase-js");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false } }
);

const { data: categories, error: ce } = await sb.from("categories").select("id,name,parent_id");
if (ce) throw new Error(ce.message);
const { data: products, error: pe } = await sb
  .from("products")
  .select("id,category_id")
  .eq("hidden", false)
  .order("id")
  .range(0, 9999);
if (pe) throw new Error(pe.message);

// Same rule the server action applies: every visible product is pushed.
const catalog = (products ?? []) as { id: number; category_id: number | null }[];
const specs = buildProductSets(categories as Category[], catalog);

const longest = specs.reduce((n, s) => Math.max(n, s.name.length), 0);
const biggestFilter = specs.reduce((n, s) => Math.max(n, s.filter.length), 0);
console.log(`catalog products: ${catalog.length}/${products?.length}`);
console.log(`sets: ${specs.length}  longest name: ${longest}  biggest filter: ${biggestFilter}`);
console.log(specs.map((s) => s.name).join("\n"));

// Every set filters on its own exact product_type — that is what makes a
// product belong to its own category and nowhere else.
const names = new Set<string>();
for (const spec of specs) {
  if (names.has(spec.name)) throw new Error(`duplicate set name ${spec.name}`);
  names.add(spec.name);
  const filter = JSON.parse(spec.filter) as { product_type?: { eq?: string } };
  if (filter.product_type?.eq !== spec.name) {
    throw new Error(`set ${spec.name} filters on ${JSON.stringify(filter)}, not its own name`);
  }
}

const byPath = new Map(specs.map((s) => [s.name, s]));
const categoryById = new Map<number, Category>((categories as Category[]).map((c) => [c.id, c]));
let checked = 0;
for (const product of catalog) {
  if (product.category_id === null) continue;
  const path = mainCategory(categoryById, product.category_id);
  if (!path) continue;
  if (!byPath.has(path)) throw new Error(`no set for catalog product_type "${path}"`);
  checked++;
}
console.log(`\nOK — every one of ${checked} products sits in exactly its own category set`);

// End-to-end against the live catalog: every set above should already exist,
// so this must be a no-op. Anything created here is a set we wanted anyway.
const token = (await sb.from("instagram_tokens").select("access_token").limit(1)).data?.[0]
  ?.access_token;
if (!token) throw new Error("no Meta token");
const result = await ensureProductSets(specs, token);
console.log(`ensure: ${JSON.stringify(result)}`);
if (result.created !== 0 || result.empty !== 0) {
  throw new Error(`expected a no-op, got ${JSON.stringify(result)}`);
}
console.log("OK — ensureProductSets is idempotent against the live catalog");
