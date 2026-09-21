export const maxDuration = 120;

import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { fetchAllDarazProducts, type DarazProductSummary, type DarazSkuSummary } from "@/lib/daraz";
import { buildWebsiteDraft } from "@/lib/daraz-sync";
import { writeProductOptionsAndVariants } from "@/lib/product-variants";

const STRIP_DIMENSION_LINE = (s: string) =>
  s.split("\n").filter((l) => !/^\s*Dimensions:/i.test(l)).join("\n");

const FIELD_BY_SOURCE: Record<string, (s: DarazProductSummary) => string | null> = {
  sku: (s) => s.sku,
  name: (s) => s.name_en,
  product_description: (s) => s.description_en,
  highlights: (s) => (s.short_description_en ? STRIP_DIMENSION_LINE(s.short_description_en) : null),
};

/** Fields that need more than a one-cell string update. */
const STRUCTURED_FIELDS = new Set(["images", "dimensions", "variants", "prices"]);

/** Imports the selected field(s) from linked Daraz listings onto selected
 * products. Images override existing ones (marketImages lead); dimensions &
 * weights write the product row; variants rebuild the whole option/variant
 * tree. Returns which product ids actually changed so the client can
 * highlight. */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const ids = (body?.ids as number[] | undefined)?.map(Number).filter(Boolean) ?? [];
  const field = String(body?.field ?? "");
  if (ids.length === 0 || (!FIELD_BY_SOURCE[field] && !STRUCTURED_FIELDS.has(field))) {
    return Response.json({ error: "Invalid ids or field" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: products, error } = await admin
      .from("products")
      .select("id, daraz_id")
      .in("id", ids);
    if (error) throw error;

    const catalog = await fetchAllDarazProducts().then((c) => c.products);

    const updatedIds: number[] = [];
    let skipped = 0;

    if (field === "images") {
      const errors: string[] = [];
      for (const p of products ?? []) {
        if (p.daraz_id == null) { skipped++; continue; }
        const summary = catalog[String(p.daraz_id)];
        const urls = summary?.images ?? [];
        if (!summary || urls.length === 0) { skipped++; continue; }
        try {
          // Product images — market images lead the summary array → index 0.
          await admin.from("product_images").delete().eq("product_id", p.id);
          const { error: imgErr } = await admin
            .from("product_images")
            .insert(urls.map((image_url, i) => ({ product_id: p.id, image_url, sort_order: i })));
          if (imgErr) throw new Error(imgErr.message);

          // Variant images — replace for variants whose sku matches a Daraz
          // SellerSku; unmatched (manually made) variants stay untouched.
          const { data: vars } = await admin
            .from("product_variants")
            .select("id, sku")
            .eq("product_id", p.id);
          const bySku = new Map(summary.skus.map((s) => [s.seller_sku, s]));
          const matched = (vars ?? []).filter((v) => v.sku && bySku.has(v.sku));
          if (matched.length > 0) {
            await admin.from("variant_images").delete().in("variant_id", matched.map((v) => v.id));
            const rows = matched.flatMap((v) =>
              (bySku.get(v.sku!)?.images ?? []).map((image_url, sort_order) => ({
                variant_id: v.id,
                image_url,
                sort_order,
              }))
            );
            if (rows.length > 0) {
              const { error: viErr } = await admin.from("variant_images").insert(rows);
              if (viErr) throw new Error(viErr.message);
            }
          }
          updatedIds.push(p.id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`#${p.id}: ${msg}`);
        }
      }
      if (errors.length > 0) {
        return Response.json({ error: errors.join(" | "), updatedIds, skipped }, { status: 207 });
      }
    } else if (field === "dimensions") {
      // Product-row dims only when they're not per-variant: one SKU, or all
      // SKUs shipping in an identical package (same rule as buildWebsiteDraft).
      for (const p of products ?? []) {
        if (p.daraz_id == null) { skipped++; continue; }
        const summary = catalog[String(p.daraz_id)];
        const skus = summary?.skus ?? [];
        const pkgKey = (s: DarazSkuSummary) =>
          `${s.weight ?? ""}|${s.length ?? ""}|${s.width ?? ""}|${s.height ?? ""}`;
        const samePackage = skus.length > 0 && new Set(skus.map(pkgKey)).size === 1;
        if (!summary || !samePackage) { skipped++; continue; }
        const sku = skus[0];
        const dims = { weight: sku.weight, length: sku.length, width: sku.width, height: sku.height };
        if (Object.values(dims).every((v) => v == null)) { skipped++; continue; }
        const { error: dimErr } = await admin.from("products").update(dims).eq("id", p.id);
        if (dimErr) throw new Error(dimErr.message);
        updatedIds.push(p.id);
      }
    } else if (field === "variants") {
      const numOrNull = (v: unknown): number | null => {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
      };
      for (const p of products ?? []) {
        if (p.daraz_id == null) { skipped++; continue; }
        const summary = catalog[String(p.daraz_id)];
        if (!summary || summary.skus.length === 0) { skipped++; continue; }
        const draft = buildWebsiteDraft(summary);
        const hasVariants = Array.isArray(draft.product_variants) && draft.product_variants.length > 0;
        try {
          await writeProductOptionsAndVariants(
            admin,
            p.id,
            (draft.product_options ?? []) as never[],
            (draft.product_variants ?? []) as never[],
            summary.name_en ?? `Daraz item ${p.daraz_id}`
          );
          // Product-row mirrors follow the draft's rule: single SKU keeps
          // its info on the row, multi-SKU rows stay null (stock too).
          await admin.from("products").update({
            dimensions_at_variant_level: draft.dimensions_at_variant_level === true,
            weight_unit: (draft.weight_unit as string) ?? "kg",
            dimension_unit: (draft.dimension_unit as string) ?? "cm",
            price: numOrNull(draft.price),
            sku: (draft.sku as string) ?? null,
            weight: numOrNull(draft.weight),
            length: numOrNull(draft.length),
            width: numOrNull(draft.width),
            height: numOrNull(draft.height),
            stock: hasVariants ? null : (numOrNull(draft.stock) ?? 0),
          }).eq("id", p.id);
        } catch (err) {
          throw new Error(
            `Variants failed for product #${p.id}: ${err instanceof Error ? err.message : err}`
          );
        }
        updatedIds.push(p.id);
      }
    } else if (field === "prices") {
      const priceOrNull = (v: unknown): number | null => {
        const n = Number(v);
        return Number.isFinite(n) && n > 0 ? n : null;
      };
      for (const p of products ?? []) {
        if (p.daraz_id == null) { skipped++; continue; }
        const summary = catalog[String(p.daraz_id)];
        if (!summary) { skipped++; continue; }
        const patch: Record<string, number | null> = {};
        patch.price = priceOrNull(summary.price);
        const { error: priceErr } = await admin.from("products").update(patch).eq("id", p.id);
        if (!priceErr) updatedIds.push(p.id);
      }
    } else {
      const pick = FIELD_BY_SOURCE[field];
      await Promise.all(
        products.map(async (p: { id: number; daraz_id: string | number | null }) => {
          if (p.daraz_id == null) {
            skipped++;
            return;
          }
          const summary = catalog[String(p.daraz_id)];
          const value = summary ? pick(summary) : null;
          if (!value) {
            skipped++;
            return;
          }
          // Strip HTML from Daraz descriptions/highlights
          const clean = value.replace(/<[^>]*>/g, "").trim();
          if (!clean) {
            skipped++;
            return;
          }
          const { error: updateErr } = await admin.from("products").update({ [field]: clean }).eq("id", p.id);
          if (!updateErr) updatedIds.push(p.id);
        })
      );
    }

    return Response.json({ updatedIds, skipped });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Daraz import failed" },
      { status: 500 }
    );
  }
}
