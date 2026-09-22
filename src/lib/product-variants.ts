import type { SupabaseClient } from "@supabase/supabase-js";
import { generateSkuFromTitle } from "@/lib/sku";
import { normalizeHex, MULTICOLOR_HEX } from "@/lib/colors";
import { variantImageRow, type VariantImageRow } from "@/lib/variant-tags";

// Rebuilds a product's option/variant tree from a website-shaped draft
// (the shape buildWebsiteDraft produces and the WhatsApp assistant edits).

export type DraftOption = {
  name?: unknown;
  has_images?: unknown;
  product_option_values?: Array<{ value?: unknown; hex?: unknown }>;
};

export type DraftVariant = Record<string, unknown>;

function toNum(x: unknown): number | null {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

/**
 * Wipes and rebuilds product_options → product_option_values →
 * product_variants (+ variant_options / variant_images) for one product.
 * Throws on the first failed write so callers can surface the message.
 *
 * Each table is written in one bulk insert rather than a row at a time.
 */
export async function writeProductOptionsAndVariants(
  admin: SupabaseClient,
  productId: number,
  options: DraftOption[],
  variants: DraftVariant[],
  fallbackSkuBase: string
): Promise<void> {
  // Children first: variant_options blocks option_value deletion, so clear
  // joins → variants (variant_images cascade) → options (values cascade).
  const { data: oldVariants } = await admin
    .from("product_variants")
    .select("id")
    .eq("product_id", productId);
  const oldVariantIds = (oldVariants ?? []).map((v) => v.id);
  if (oldVariantIds.length > 0) {
    await admin.from("variant_options").delete().in("variant_id", oldVariantIds);
  }
  await admin.from("product_variants").delete().eq("product_id", productId);
  await admin.from("product_options").delete().eq("product_id", productId);

  // Dedupe option names and values so a bulk insert can't trip the
  // (product_id, name) unique constraint on a messy draft.
  const normalized = new Map<string, { has_images: boolean; values: string[]; hexes: Record<string, string> }>();
  for (const opt of options) {
    const name = String(opt.name ?? "Variant").trim() || "Variant";
    const entry = normalized.get(name) ?? { has_images: false, values: [], hexes: {} };
    if (opt.has_images === true) entry.has_images = true;
    for (const val of opt.product_option_values ?? []) {
      const v = String(val.value ?? "").trim();
      if (v && !entry.values.includes(v)) entry.values.push(v);
      const hex = /^multicolou?r$/i.test(v) ? MULTICOLOR_HEX : normalizeHex(val.hex);
      if (v && hex) entry.hexes[v] = hex;
    }
    normalized.set(name, entry);
  }

  // option value text → option_value_id (value text is unique across the
  // product's options by construction of the draft).
  const valueIdMap: Record<string, number> = {};

  if (normalized.size > 0) {
    const { data: insertedOptions, error: optErr } = await admin
      .from("product_options")
      .insert(
        [...normalized.entries()].map(([name, entry]) => ({
          product_id: productId,
          name,
          has_images: entry.has_images,
        }))
      )
      .select("id, name");
    if (optErr || !insertedOptions) throw new Error(`Option insert failed: ${optErr?.message}`);

    const optionIdByName = new Map(
      (insertedOptions as { id: number; name: string }[]).map((r) => [r.name, r.id])
    );

    const valueRows = [...normalized.entries()].flatMap(([name, entry]) =>
      entry.values.map((value) => ({
        option_id: optionIdByName.get(name)!,
        value,
        hex: entry.hexes[value] ?? null,
      }))
    );
    if (valueRows.length > 0) {
      const { data: insertedValues, error: valErr } = await admin
        .from("product_option_values")
        .insert(valueRows)
        .select("id, option_id, value");
      if (valErr || !insertedValues) throw new Error(`Option value insert failed: ${valErr?.message}`);

      const valueIdByKey = new Map(
        (insertedValues as { id: number; option_id: number; value: string }[]).map((r) => [
          `${r.option_id}\u0000${r.value}`,
          r.id,
        ])
      );
      for (const [name, entry] of normalized) {
        const optionId = optionIdByName.get(name)!;
        for (const value of entry.values) {
          valueIdMap[value] = valueIdByKey.get(`${optionId}\u0000${value}`)!;
        }
      }
    }
  }

  if (variants.length === 0) return;

  const { data: insertedVariants, error: variantErr } = await admin
    .from("product_variants")
    .insert(
      variants.map((vr) => ({
        product_id: productId,
        price: toNum(vr.price) ?? 0,
        weight: toNum(vr.weight),
        length: toNum(vr.length),
        width: toNum(vr.width),
        height: toNum(vr.height),
        stock: toNum(vr.stock) ?? 0,
        sku: String(vr.sku ?? "").trim() || generateSkuFromTitle(fallbackSkuBase),
        weight_unit: (vr.weight_unit as string) ?? "kg",
        dimension_unit: (vr.dimension_unit as string) ?? "cm",
      }))
    )
    .select("id");
  if (variantErr || !insertedVariants) throw new Error(`Variant insert failed: ${variantErr?.message}`);

  // A single multi-row INSERT assigns serial ids in tuple order, so sorting
  // the returned ids maps them back to the input variants.
  const variantIds = (insertedVariants as { id: number }[])
    .map((r) => r.id)
    .sort((a, b) => a - b);
  if (variantIds.length !== variants.length) throw new Error("Variant insert count mismatch");

  const allJoins: { variant_id: number; option_value_id: number }[] = [];
  const allImages: VariantImageRow[] = [];

  variants.forEach((vr, i) => {
    const variantId = variantIds[i];

    if (Array.isArray(vr.variant_options)) {
      for (const o of vr.variant_options as Array<{ value?: unknown }>) {
        const optionValueId = valueIdMap[String(o.value ?? "").trim()];
        if (optionValueId != null) {
          allJoins.push({ variant_id: variantId, option_value_id: optionValueId });
        }
      }
    }

    if (Array.isArray(vr.variant_images)) {
      let sortOrder = 0;
      for (const raw of vr.variant_images as Array<{ image_url?: unknown; tag_x?: unknown; tag_y?: unknown }>) {
        const url = String(raw?.image_url ?? "");
        if (!url) continue;
        const x = toNum(raw?.tag_x);
        const y = toNum(raw?.tag_y);
        allImages.push(variantImageRow(variantId, url, sortOrder++, x != null && y != null ? { x, y } : null));
      }
    }
  });

  if (allJoins.length > 0) {
    const { error } = await admin.from("variant_options").insert(allJoins);
    if (error) throw new Error(`Variant option join failed: ${error.message}`);
  }
  if (allImages.length > 0) {
    const { error } = await admin.from("variant_images").insert(allImages);
    if (error) throw new Error(`Variant images insert failed: ${error.message}`);
  }
}
