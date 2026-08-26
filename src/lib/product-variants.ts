import type { SupabaseClient } from "@supabase/supabase-js";
import { generateSkuFromTitle } from "@/lib/sku";

// Rebuilds a product's option/variant tree from a website-shaped draft
// (the shape buildWebsiteDraft produces and the WhatsApp assistant edits).

export type DraftOption = {
  name?: unknown;
  has_images?: unknown;
  product_option_values?: Array<{ value?: unknown }>;
};

export type DraftVariant = Record<string, unknown>;

/**
 * Wipes and rebuilds product_options → product_option_values →
 * product_variants (+ variant_options / variant_images) for one product.
 * Throws on the first failed write so callers can surface the message.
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

  // option value text → option_value_id (value text is unique across the
  // product's options by construction of the draft).
  const valueIdMap: Record<string, number> = {};
  for (const opt of options) {
    const optName = String(opt.name ?? "Variant").trim() || "Variant";
    const row = { product_id: productId, name: optName, has_images: opt.has_images === true };
    const { data: optRows } = await admin
      .from("product_options")
      .upsert(row, { onConflict: "product_id,name", ignoreDuplicates: true })
      .select("id");
    let optRow = optRows?.[0] as { id: number } | undefined;
    if (!optRow) {
      const { data: existing } = await admin
        .from("product_options")
        .select("id")
        .eq("product_id", productId)
        .eq("name", optName)
        .single<{ id: number }>();
      optRow = existing ?? undefined;
    }
    if (!optRow) throw new Error(`Option insert failed for "${optName}"`);
    for (const val of opt.product_option_values ?? []) {
      const v = String(val.value ?? "").trim();
      if (!v) continue;
      const { data: valRows } = await admin
        .from("product_option_values")
        .upsert({ option_id: optRow.id, value: v }, { ignoreDuplicates: true })
        .select("id");
      let valRow = valRows?.[0] as { id: number } | undefined;
      if (!valRow) {
        const { data: existing } = await admin
          .from("product_option_values")
          .select("id")
          .eq("option_id", optRow.id)
          .eq("value", v)
          .single<{ id: number }>();
        valRow = existing ?? undefined;
      }
      if (!valRow) throw new Error(`Option value insert failed for "${v}"`);
      valueIdMap[v] = valRow.id;
    }
  }

  for (const vr of variants) {
    const num = (x: unknown): number | null => {
      const n = Number(x);
      return Number.isFinite(n) ? n : null;
    };
    const vStock = num(vr.stock) ?? 0;
    const vSku = String(vr.sku ?? "").trim() || generateSkuFromTitle(fallbackSkuBase);
    const { data: vRow, error } = await admin
      .from("product_variants")
      .insert({
        product_id: productId,
        price: num(vr.price) ?? 0,
        special_price: num(vr.special_price),
        weight: num(vr.weight),
        length: num(vr.length),
        width: num(vr.width),
        height: num(vr.height),
        stock: vStock,
        sku: vSku,
        availability: vr.availability === false ? false : vStock > 0,
        weight_unit: (vr.weight_unit as string) ?? "kg",
        dimension_unit: (vr.dimension_unit as string) ?? "cm",
      })
      .select("id")
      .single<{ id: number }>();
    if (error || !vRow) throw new Error(`Variant insert failed: ${error?.message}`);

    const joins = Array.isArray(vr.variant_options)
      ? (vr.variant_options as Array<{ name?: unknown; value?: unknown }>)
          .map((o) => ({
            variant_id: vRow.id,
            option_value_id: valueIdMap[String(o.value ?? "").trim()],
          }))
          .filter((j): j is { variant_id: number; option_value_id: number } => j.option_value_id != null)
      : [];
    if (joins.length > 0) {
      const { error: joinErr } = await admin.from("variant_options").insert(joins);
      if (joinErr) throw new Error(`Variant option join failed: ${joinErr.message}`);
    }

    const variantImages = Array.isArray(vr.variant_images)
      ? (vr.variant_images as Array<{ image_url?: unknown }>)
          .map((i) => String(i?.image_url ?? ""))
          .filter(Boolean)
      : [];
    if (variantImages.length > 0) {
      const { error: imgErr } = await admin
        .from("variant_images")
        .insert(variantImages.map((image_url, i) => ({ variant_id: vRow.id, image_url, sort_order: i })));
      if (imgErr) throw new Error(`Variant images insert failed: ${imgErr.message}`);
    }
  }
}
