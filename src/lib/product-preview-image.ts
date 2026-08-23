import sharp from "sharp";
import type { DarazProductSummary } from "@/lib/daraz";

// Renders a listing draft as a single PNG (WhatsApp image attachment) using
// the storefront palette. Text is laid out manually onto an SVG canvas which
// librsvg rasterizes via sharp; product photos are fetched and embedded as
// base64 so nothing external is needed at view time.

const W = 840;
const PAD = 40;
const INK = "#2D2A2E";
const MUTED = "#6B5E5E";
const ROSE = "#D4728C";
const VELVET = "#8B3A62";
const BG = "#FFFBF7";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function wrap(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of String(text ?? "").split("\n")) {
    if (!para.trim()) continue;
    let line = "";
    for (const word of para.split(/\s+/)) {
      if ((line + " " + word).trim().length > maxChars) {
        if (line) out.push(line.trim());
        line = word;
      } else {
        line += " " + word;
      }
    }
    if (line.trim()) out.push(line.trim());
  }
  return out;
}

async function embedImage(url: string, size: number): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const png = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(size, size, { fit: "cover" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch (err) {
    console.error("[Preview Image] embed failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function renderProductPreviewImage(opts: {
  darazId: string;
  summary?: DarazProductSummary | null;
  draft: Partial<Record<string, unknown>>;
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
    .slice(0, 1400);
  const highlights = String(d.highlights ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•\d.\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
  const images = Array.isArray(d.images)
    ? (d.images as string[]).slice(0, 4)
    : (s?.images ?? []).slice(0, 4);

  // ---- layout ----
  type Op = { svg: string; h: number };
  const ops: Op[] = [];
  let y = PAD;

  // header
  ops.push({
    svg: `<text x="${PAD}" y="${y + 22}" font-family="Georgia, 'DejaVu Serif', serif" font-style="italic" font-size="28" fill="${VELVET}">Ladies Charm</text>
<rect x="${W - PAD - 170}" y="${y}" width="170" height="32" rx="16" fill="${ROSE}"/>
<text x="${W - PAD - 85}" y="${y + 21}" text-anchor="middle" font-size="13" letter-spacing="2" fill="#ffffff" font-weight="bold">DARAZ DRAFT</text>`,
    h: 46,
  });
  y += 46;

  // title
  const titleLines = wrap(name, 40);
  for (const line of titleLines) {
    ops.push({
      svg: `<text x="${PAD}" y="${y + 30}" font-family="Georgia, 'DejaVu Serif', serif" font-size="29" fill="${INK}">${esc(line)}</text>`,
      h: 38,
    });
    y += 38;
  }
  y += 8;

  // prices
  if (special != null) {
    ops.push({
      svg: `<text x="${PAD}" y="${y + 32}"><tspan font-size="34" font-weight="bold" fill="${VELVET}">Rs. ${special}</tspan><tspan font-size="22" fill="${MUTED}" text-decoration="line-through" dx="14">Rs. ${price}</tspan></text>`,
      h: 44,
    });
  } else {
    ops.push({
      svg: `<text x="${PAD}" y="${y + 32}" font-size="34" font-weight="bold" fill="${VELVET}">Rs. ${price}</text>`,
      h: 44,
    });
  }
  y += 44;

  // stock pill
  const pillText = stock > 0 ? `${stock} in stock` : "Out of stock";
  const pillFill = stock > 0 ? "#e7f4ea" : "#fdeaea";
  const pillInk = stock > 0 ? "#1c7c36" : "#b3261e";
  ops.push({
    svg: `<rect x="${PAD}" y="${y}" width="${pillText.length * 10 + 34}" height="30" rx="15" fill="${pillFill}"/>
<text x="${PAD + 17}" y="${y + 20}" font-size="15" font-weight="600" fill="${pillInk}">${pillText}</text>`,
    h: 44,
  });
  y += 44;

  // images
  if (images.length > 0) {
    const size = Math.floor((W - PAD * 2 - 12 * (images.length - 1)) / images.length);
    const embedded = await Promise.all(images.map((u) => embedImage(u, size * 2)));
    let imgsSvg = "";
    embedded.forEach((uri, i) => {
      const x = PAD + i * (size + 12);
      if (uri) {
        imgsSvg += `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${uri}" preserveAspectRatio="xMidYMid slice"/>`;
      } else {
        imgsSvg += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="10" fill="#efe4dd"/>`;
      }
    });
    ops.push({ svg: imgsSvg, h: size + 18 });
    y += size + 18;
  }

  // highlights
  if (highlights.length > 0) {
    y += 10;
    ops.push({
      svg: `<text x="${PAD}" y="${y + 20}" font-family="Georgia, 'DejaVu Serif', serif" font-size="21" fill="${VELVET}">Highlights</text>`,
      h: 34,
    });
    y += 34;
    for (const h of highlights) {
      const [first, ...rest] = wrap(h, 68);
      ops.push({
        svg: `<circle cx="${PAD + 8}" cy="${y + 12}" r="3.5" fill="${ROSE}"/><text x="${PAD + 24}" y="${y + 17}" font-size="16.5" fill="${INK}">${esc(first)}</text>${
          rest
            .map(
              (l, i) =>
                `<text x="${PAD + 24}" y="${y + 17 + (i + 1) * 23}" font-size="16.5" fill="${INK}">${esc(l)}</text>`
            )
            .join("")
        }`,
        h: rest.length * 23 + 27,
      });
      y += rest.length * 23 + 27;
    }
  }

  // description
  if (description) {
    y += 12;
    ops.push({
      svg: `<text x="${PAD}" y="${y + 20}" font-family="Georgia, 'DejaVu Serif', serif" font-size="21" fill="${VELVET}">Description</text>`,
      h: 34,
    });
    y += 34;
    for (const line of wrap(description, 82)) {
      ops.push({
        svg: `<text x="${PAD}" y="${y + 17}" font-size="15.5" fill="${INK}">${esc(line)}</text>`,
        h: 23,
      });
      y += 23;
    }
  }

  // details footer
  y += 16;
  const detailLine = `SKU ${esc(String(d.sku ?? s?.sku ?? "—"))}   ·   daraz.pk/products/i${darazId}.html`;
  ops.push({
    svg: `<rect x="${PAD - 8}" y="${y - 4}" width="${W - PAD * 2 + 16}" height="40" rx="10" fill="#f5ebe0"/>
<text x="${PAD + 4}" y="${y + 21}" font-size="14" fill="${MUTED}">${detailLine}</text>`,
    h: 52,
  });
  y += 52;

  const height = y + PAD;

  const svg = `<svg width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${W}" height="${height}" fill="${BG}"/>
<rect x="0" y="0" width="8" height="${height}" fill="${ROSE}"/>
${ops.map((o) => o.svg).join("\n")}
</svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}
