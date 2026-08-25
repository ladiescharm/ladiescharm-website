import { ImageResponse } from "next/og";
import type { DarazProductSummary } from "@/lib/daraz";

// Renders a listing draft as a PNG via next/og (satori) — pure managed
// runtime, no native image libs. Same visual design as the storefront
// palette: ivory bg, rose accents, velvet prices. Shows EVERY draft field:
// copy, prices, stock, package, options and the full variant table.

type DraftImage = { image_url?: unknown; sort_order?: unknown };
type DraftOptionValue = { value?: unknown };
type DraftOption = { name?: unknown; has_images?: unknown; product_option_values?: DraftOptionValue[] };
type DraftVariantOption = { name?: unknown; value?: unknown };
type DraftVariantImage = { image_url?: unknown; sort_order?: unknown };
type DraftVariant = {
  price?: unknown;
  special_price?: unknown;
  weight?: unknown;
  length?: unknown;
  width?: unknown;
  height?: unknown;
  stock?: unknown;
  sku?: unknown;
  availability?: unknown;
  weight_unit?: unknown;
  dimension_unit?: unknown;
  variant_options?: DraftVariantOption[];
  variant_images?: DraftVariantImage[];
};

const numOrNull = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** "0.1 kg · 18×15×2 cm" — only the parts that exist. */
function fmtPackage(
  w: number | null, l: number | null, wd: number | null, h: number | null,
  wu: string, du: string
): string {
  const parts: string[] = [];
  if (w != null) parts.push(`${w} ${wu}`);
  if (l != null || wd != null || h != null) {
    parts.push(`${l ?? "?"}×${wd ?? "?"}×${h ?? "?"} ${du}`);
  }
  return parts.join(" · ");
}

export async function renderProductPreviewImage(opts: {
  darazId: string;
  summary?: DarazProductSummary | null;
  draft: Partial<Record<string, unknown>>;
  categoryName?: string | null;
}): Promise<Buffer> {
  const { darazId } = opts;
  const d = opts.draft;
  const s = opts.summary;

  // Website-shaped drafts carry product_images objects + product_variants;
  // legacy drafts carry flat images/price/stock.
  const draftVariants: DraftVariant[] = Array.isArray(d.product_variants)
    ? (d.product_variants as DraftVariant[])
    : [];
  const images = Array.isArray(d.product_images)
    ? (d.product_images as DraftImage[]).map((i) => String(i?.image_url ?? "")).filter(Boolean)
    : Array.isArray(d.images)
      ? (d.images as string[])
      : (s?.images ?? []);
  const draftOptions: DraftOption[] = Array.isArray(d.product_options)
    ? (d.product_options as DraftOption[])
    : [];

  const varPrices = draftVariants.map((v) => Number(v.price)).filter(Number.isFinite);
  const name = String(d.name ?? s?.name_en ?? "Untitled draft");
  const price = Number(d.price ?? varPrices[0] ?? s?.price ?? 0);
  const specialRaw = d.special_price == null ? null : Number(d.special_price);
  const special = specialRaw != null && specialRaw > 0 && specialRaw < price ? specialRaw : null;
  const stock = draftVariants.length
    ? draftVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
    : Number(d.stock ?? s?.stock ?? 0);
  const description = String(d.product_description ?? s?.description_en ?? "")
    .replace(/<[^>]*>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .trim()
    .slice(0, 1500);
  const highlights = String(d.highlights ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•\d.\s]+/, "").trim())
    .filter(Boolean);
  const tags = Array.isArray(d.tags)
    ? (d.tags as unknown[]).map(String).filter(Boolean)
    : [];
  // Sync-time drafts carry category_name from the rewrite; conversation
  // drafts carry only category_id — the webhook caller resolves the name.
  const categoryName = String(d.category_name ?? opts.categoryName ?? "");
  const categoryId = numOrNull(d.category_id);

  const wu = String(d.weight_unit ?? "kg");
  const du = String(d.dimension_unit ?? "cm");

  // Product-level package (single-SKU drafts mirror their lone variant).
  const productPackage = fmtPackage(
    numOrNull(d.weight), numOrNull(d.length), numOrNull(d.width), numOrNull(d.height), wu, du
  );

  // Everything needed to render one variant row.
  const variantRows = draftVariants.map((v) => ({
    combo: Array.isArray(v.variant_options)
      ? v.variant_options.map((o) => String(o.value ?? "")).filter(Boolean).join(", ")
      : "",
    sku: String(v.sku ?? ""),
    price: numOrNull(v.price),
    specialPrice: numOrNull(v.special_price),
    stock: numOrNull(v.stock),
    available: v.availability !== false,
    pkg: fmtPackage(numOrNull(v.weight), numOrNull(v.length), numOrNull(v.width), numOrNull(v.height),
      String(v.weight_unit ?? wu), String(v.dimension_unit ?? du)),
    thumbs: Array.isArray(v.variant_images)
      ? (v.variant_images as DraftVariantImage[]).map((i) => String(i?.image_url ?? "")).filter(Boolean)
      : [],
  }));

  // Fixed-height estimate (satori needs dimensions up front). Lines are
  // counted the way the renderer actually breaks them: explicit \n first,
  // then a conservative wrap estimate per paragraph — undercounting here is
  // what made text overflow onto the footer bar.
  const countLines = (text: string, charsPerLine: number) =>
    text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  const titleLines = countLines(name, 38);
  const descLines = description ? countLines(description, 70) : 0;
  const highlightLines = highlights.reduce(
    (n, h) => n + Math.max(1, Math.ceil(h.length / 65)),
    0
  );
  const imgRows = Math.ceil(images.length / 4);
  const metaText = [
    categoryName || categoryId != null ? `Category: ${categoryName || `#${categoryId}`}` : "",
    tags.length ? `Tags: ${tags.join(", ")}` : "",
    draftVariants.length > 1
      ? `${draftVariants.length} variants · Rs. ${Math.min(...varPrices)}–${Math.max(...varPrices)}`
      : "",
  ].filter(Boolean).join("\n");
  const metaLines = metaText ? countLines(metaText, 80) : 0;
  // Variant rows: combo text wraps next to the numbers column; sku + package
  // lines stack below it.
  const variantRowsHeight = variantRows.reduce(
    (n, r) =>
      n +
      Math.max(
        56,
        12 + 20 * countLines(r.combo || r.sku || "—", 46) + (r.sku ? 15 : 0) + (r.pkg ? 17 : 0)
      ) +
      6,
    0
  );

  const height =
    60 + titleLines * 40 + 8 + 52 + 52 + (metaLines ? metaLines * 22 + 14 : 0) +
    (productPackage ? 30 : 0) +
    (images.length ? imgRows * 190 + 16 : 0) +
    (highlights.length ? 40 + highlightLines * 26 + 12 : 0) +
    (description ? 46 + descLines * 24 + 10 : 0) +
    (variantRows.length ? 40 + variantRowsHeight + 16 : 0) +
    78 + 40 + 30;

  const png = await new ImageResponse(
    (
      <div
        style={{
          width: 840,
          height,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#FFFBF7",
          color: "#2D2A2E",
          fontSize: 16,
          borderLeft: "8px solid #D4728C",
          padding: "28px 36px",
        }}
      >
        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: "serif", fontStyle: "italic", fontSize: 28, color: "#8B3A62" }}>Ladies Charm</div>
          <div style={{ display: "flex", gap: 8 }}>
            {d.is_new === true && (
              <div style={{ backgroundColor: "#e7f4ea", color: "#1c7c36", borderRadius: 999, padding: "6px 14px", fontSize: 13, fontWeight: 700 }}>NEW</div>
            )}
            <div
              style={{
                backgroundColor: "#D4728C",
                color: "#ffffff",
                borderRadius: 999,
                padding: "6px 18px",
                fontSize: 13,
                letterSpacing: 2,
                fontWeight: 700,
              }}
            >
              DARAZ DRAFT
            </div>
          </div>
        </div>

        {/* title */}
        <div style={{ fontFamily: "serif", fontSize: 29, lineHeight: "40px", marginBottom: 8 }}>{name}</div>

        {/* prices */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 10 }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#8B3A62" }}>
            Rs. {special ?? price}
          </div>
          {special != null && (
            <div style={{ display: "flex", fontSize: 22, color: "#6B5E5E", textDecoration: "line-through" }}>
              Rs. {price}
            </div>
          )}
        </div>

        {/* stock pill */}
        <div
          style={{
            alignSelf: "flex-start",
            backgroundColor: stock > 0 ? "#e7f4ea" : "#fdeaea",
            color: stock > 0 ? "#1c7c36" : "#b3261e",
            borderRadius: 999,
            padding: "5px 16px",
            fontSize: 15,
            fontWeight: 600,
            marginBottom: 14,
          }}
        >
          {stock > 0 ? `${stock} in stock` : "Out of stock"}
        </div>

        {/* category + tags */}
        {metaText && (
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 10, fontSize: 15, lineHeight: "22px", color: "#6B5E5E" }}>
            <div style={{ whiteSpace: "pre-wrap" }}>{metaText}</div>
          </div>
        )}

        {/* product-level package */}
        {productPackage && (
          <div style={{ display: "flex", marginBottom: 10, fontSize: 15, color: "#6B5E5E" }}>
            Package: {productPackage}
          </div>
        )}

        {/* images — every product photo, uniform squares, 4 per row */}
        {images.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
            {images.map((u, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={u}
                alt=""
                width={178}
                height={178}
                style={{ objectFit: "cover", borderRadius: 10, border: "1px solid #E8D5CC" }}
              />
            ))}
          </div>
        )}

        {/* highlights */}
        {highlights.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 12 }}>
            <div style={{ fontFamily: "serif", fontSize: 21, color: "#8B3A62", marginBottom: 8 }}>Highlights</div>
            {highlights.map((h, i) => (
              <div key={i} style={{ display: "flex", marginBottom: 5 }}>
                <div style={{ width: 22, color: "#D4728C" }}>•</div>
                <div>{h}</div>
              </div>
            ))}
          </div>
        )}

        {/* description */}
        {description && (
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 12 }}>
            <div style={{ fontFamily: "serif", fontSize: 21, color: "#8B3A62", marginBottom: 8 }}>Description</div>
            <div style={{ whiteSpace: "pre-wrap", lineHeight: "24px" }}>{description}</div>
          </div>
        )}

        {/* variants — every field of every variant */}
        {variantRows.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 12 }}>
            <div style={{ display: "flex", fontFamily: "serif", fontSize: 21, color: "#8B3A62", marginBottom: 8 }}>
              {`Variants (${variantRows.length})`}
            </div>
            {variantRows.map((r, i) => {
              const vSpecial = r.specialPrice != null && r.specialPrice > 0 && r.specialPrice < (r.price ?? 0)
                ? r.specialPrice
                : null;
              const label = r.combo || r.sku || "—";
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: "7px 10px",
                    marginBottom: 6,
                    backgroundColor: i % 2 === 0 ? "#f9f1ec" : "transparent",
                    borderRadius: 8,
                  }}
                >
                  {/* line 1: combo — price */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                    <div style={{ display: "flex", fontWeight: 600, fontSize: 15 }}>{label}</div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                      <div style={{ display: "flex", fontWeight: 700, fontSize: 17, color: "#8B3A62" }}>
                        {`Rs. ${vSpecial ?? r.price ?? "—"}`}
                      </div>
                      {vSpecial != null && (
                        <div style={{ display: "flex", fontSize: 13, color: "#6B5E5E", textDecoration: "line-through" }}>
                          {`Rs. ${r.price}`}
                        </div>
                      )}
                    </div>
                  </div>
                  {/* line 2: sku · package · stock */}
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#6B5E5E", marginTop: 3 }}>
                    <div style={{ display: "flex" }}>{[r.sku, r.pkg].filter(Boolean).join(" · ") || " "}</div>
                    <div style={{ display: "flex", color: r.available && (r.stock ?? 0) > 0 ? "#1c7c36" : "#b3261e" }}>
                      {`${r.stock ?? 0} in stock${r.available ? "" : " · unavailable"}`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* details bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            marginTop: "auto",
            backgroundColor: "#f5ebe0",
            borderRadius: 10,
            padding: "10px 16px",
            fontSize: 14,
            color: "#6B5E5E",
          }}
        >
          SKU {String(d.sku ?? draftVariants[0]?.sku ?? s?.sku ?? "—")}
          {draftOptions.length > 0
            ? ` · Option: ${draftOptions.map((o) =>
                `${String(o.name ?? "?")} (${(o.product_option_values ?? []).length})`
              ).join(", ")}`
            : ""}
          {" · "}daraz.pk/products/i{darazId}.html
        </div>
      </div>
    ),
    { width: 840, height }
  );

  return Buffer.from(await png.arrayBuffer());
}
