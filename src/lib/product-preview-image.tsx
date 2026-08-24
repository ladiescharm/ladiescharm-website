import { ImageResponse } from "next/og";
import type { DarazProductSummary } from "@/lib/daraz";

// Renders a listing draft as a PNG via next/og (satori) — pure managed
// runtime, no native image libs. Same visual design as the storefront
// palette: ivory bg, rose accents, velvet prices.

export async function renderProductPreviewImage(opts: {
  darazId: string;
  summary?: DarazProductSummary | null;
  draft: Partial<Record<string, unknown>>;
  categoryName?: string | null;
}): Promise<Buffer> {
  const { darazId } = opts;
  const d = opts.draft;
  const s = opts.summary;

  const name = String(d.name ?? s?.name_en ?? "Untitled draft");
  const price = Number(d.price ?? s?.price ?? 0);
  const specialRaw = d.special_price == null ? null : Number(d.special_price);
  const special = specialRaw != null && specialRaw > 0 && specialRaw < price ? specialRaw : null;
  const stock = Number(d.stock ?? s?.stock ?? 0);
  const description = String(d.product_description ?? s?.description_en ?? "")
    .replace(/<[^>]*>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 1200);
  const highlights = String(d.highlights ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•\d.\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
  const images = Array.isArray(d.images) ? (d.images as string[]) : (s?.images ?? []);
  const tags = Array.isArray(d.tags)
    ? (d.tags as unknown[]).map(String).filter(Boolean).slice(0, 12)
    : [];
  // Sync-time drafts carry category_name from the rewrite; conversation
  // drafts carry only category_id — the webhook caller resolves the name.
  const categoryName = String(d.category_name ?? opts.categoryName ?? "");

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
    categoryName ? `Category: ${categoryName}` : "",
    tags.length ? `Tags: ${tags.join(", ")}` : "",
  ].filter(Boolean).join("\n");
  const metaLines = metaText ? countLines(metaText, 80) : 0;
  const height =
    60 + titleLines * 40 + 8 + 52 + 52 + (metaLines ? metaLines * 22 + 14 : 0) +
    (images.length ? imgRows * 190 + 16 : 0) +
    (highlights.length ? 46 + highlightLines * 30 : 0) +
    (description ? 46 + descLines * 24 + 10 : 0) +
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
          <div style={{ display: "flex", flexDirection: "column", marginBottom: 14, fontSize: 15, lineHeight: "22px", color: "#6B5E5E" }}>
            <div style={{ whiteSpace: "pre-wrap" }}>{metaText}</div>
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

        {/* details bar */}
        <div
          style={{
            display: "flex",
            marginTop: "auto",
            backgroundColor: "#f5ebe0",
            borderRadius: 10,
            padding: "10px 16px",
            fontSize: 14,
            color: "#6B5E5E",
          }}
        >
          SKU {String(d.sku ?? s?.sku ?? "—")} · daraz.pk/products/i{darazId}.html
        </div>
      </div>
    ),
    { width: 840, height }
  );

  return Buffer.from(await png.arrayBuffer());
}
