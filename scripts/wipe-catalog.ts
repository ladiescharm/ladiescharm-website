/**
 * Empty the Meta catalog: every product set, then every item.
 *
 * Run: `./node_modules/.bin/jiti scripts/wipe-catalog.ts`
 */
import { readFileSync } from "node:fs";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const CATALOG = process.env.META_CATALOG_ID;
if (!CATALOG) throw new Error("Missing META_CATALOG_ID");

const { createClient } = await import("@supabase/supabase-js");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false },
});
const tokenRows = await sb.from("instagram_tokens").select("access_token").limit(1);
const token = tokenRows.data?.[0]?.access_token;
if (!token) throw new Error("No Meta access token");

const BASE = `https://graph.facebook.com/v26.0/${CATALOG}`;

async function page(edge: string, fields: string): Promise<Record<string, string>[]> {
  const out: Record<string, string>[] = [];
  let next = `${BASE}/${edge}?fields=${fields}&limit=100&access_token=${token}`;
  while (next) {
    const payload = (await (await fetch(next)).json()) as {
      data?: Record<string, string>[];
      paging?: { next?: string };
      error?: { message: string };
    };
    if (payload.error) throw new Error(`${edge}: ${payload.error.message}`);
    out.push(...(payload.data ?? []));
    next = payload.paging?.next ?? "";
  }
  return out;
}

async function countItems(): Promise<number> {
  const payload = (await (await fetch(`${BASE}/products?fields=id&limit=100&access_token=${token}`)).json()) as {
    data?: unknown[];
    error?: { message: string };
  };
  if (payload.error) throw new Error(payload.error.message);
  return payload.data?.length ?? 0;
}

// Sets first: Meta will not create an empty set, and deleting the items first
// can leave the sets in a state their DELETE rejects.
const sets = await page("product_sets", "id,name");
let setOk = 0;
for (const set of sets) {
  // A set is a top-level object: DELETE /v26.0/{set_id}, not /{catalog}/{set_id}.
  const res = await fetch(`https://graph.facebook.com/v26.0/${set.id}?access_token=${token}`, {
    method: "DELETE",
  });
  const payload = (await res.json()) as { success?: boolean; error?: { message: string } };
  if (payload.success) setOk += 1;
  else console.warn(`  set "${set.name}" not deleted: ${JSON.stringify(payload)}`);
}
console.log(`sets: ${setOk}/${sets.length} deleted`);

const items = await page("products", "retailer_id");
console.log(`items to delete: ${items.length}`);

if (items.length) {
  const body = new URLSearchParams();
  body.set("item_type", "PRODUCT_ITEM");
  body.set(
    "requests",
    JSON.stringify(
      // items_batch addresses items by their retailer_id, not Meta's own id.
      items.map((item) => ({ method: "DELETE", data: { id: item.retailer_id } }))
    )
  );
  body.set("access_token", token);
  const payload = (await (
    await fetch(`${BASE}/items_batch`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    })
  ).json()) as { handles?: string[]; error?: { message: string } };
  if (payload.error) throw new Error(payload.error.message);
  console.log(`batch accepted: ${payload.handles?.length ?? 0} handle(s)`);

  for (let i = 0; i < 30; i++) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const left = await countItems();
    console.log(`  remaining: ${left}`);
    if (left === 0) break;
  }
}

const setsLeft = await page("product_sets", "id,name");
console.log(`done — sets left: ${setsLeft.length} (${setsLeft.map((s) => s.name).join(", ")})`);
