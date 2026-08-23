import type { DarazProductSummary } from "@/lib/daraz";

// Minimal single-file draft preview styled after the ladiescharm.com palette.

type PreviewDraft = Partial<Record<string, unknown>>;

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function plainFromHtml(html: unknown, limit = 4000): string {
  const text = String(html ?? "")
    .replace(/<[^>]*>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function highlightsToBullets(draft: PreviewDraft): string {
  const raw = String(draft.highlights ?? "");
  return raw
    .split("\n")
    .map((l) => l.replace(/^[-*•\d.\s]+/, "").trim())
    .filter(Boolean)
    .map((l) => `<li>${esc(l)}</li>`)
    .join("");
}

export function renderProductPreviewHtml(opts: {
  darazId: string;
  summary?: DarazProductSummary | null;
  draft: PreviewDraft;
}): string {
  const { darazId } = opts;
  const d = opts.draft;
  const s = opts.summary;

  const name = String(d.name ?? s?.name_en ?? "Untitled draft");
  const price = Number(d.price ?? s?.price ?? 0);
  const special = d.special_price == null ? null : Number(d.special_price);
  const stock = Number(d.stock ?? s?.stock ?? 0);
  const description = plainFromHtml(d.product_description ?? s?.description_en);
  const images = Array.isArray(d.images) ? (d.images as string[]) : (s?.images ?? []);
  const tags = Array.isArray(d.tags) ? (d.tags as string[]).map(esc) : [];
  const categoryName = d.category_name ? String(d.category_name) : `Category #${d.category_id ?? "?"}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Draft — ${esc(name)}</title>
<style>
  body { background:#FFFBF7; color:#2D2A2E; font:15px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin:0; padding:20px; }
  main { max-width:720px; margin:0 auto; }
  h1 { font-family:Georgia, serif; font-size:22px; font-weight:normal; margin:14px 0; }
  h2 { font-family:Georgia, serif; font-size:17px; font-weight:normal; color:#8B3A62; margin:22px 0 8px; }
  .brand { color:#8B3A62; font-style:italic; font-family:Georgia, serif; }
  .tag { background:#D4728C; color:#fff; border-radius:999px; padding:3px 12px; font-size:11px; text-transform:uppercase; letter-spacing:1px; }
  img { width:100%; aspect-ratio:1; object-fit:cover; border-radius:10px; display:block; }
  .imgs { display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:10px; margin:12px 0; }
  .price { font-size:22px; font-weight:700; color:#8B3A62; }
  .was { text-decoration:line-through; color:#6B5E5E; margin-left:8px; }
  ul { padding-left:20px; } li { margin-bottom:4px; }
  .desc { white-space:pre-wrap; }
  p { margin:6px 0; }
  table { border-collapse:collapse; width:100%; margin-top:8px; font-size:13.5px; }
  td { padding:5px 8px; border-bottom:1px solid #E8D5CC; }
  td:first-child { color:#6B5E5E; width:170px; }
</style>
</head>
<body>
<main>
  <p><span class="tag">Daraz Draft</span> <span class="brand">Ladies Charm</span></p>
  <h1>${esc(name)}</h1>
  <p><span class="price">Rs. ${special != null && special > 0 && special < price ? special : price}</span>${
    special != null && special > 0 && special < price ? `<span class="was">Rs. ${price}</span>` : ""
  }</p>

  <h2>Images (${images.length})</h2>
  <div class="imgs">${images.map((u) => `<img src="${esc(u)}" alt="" />`).join("")}</div>

  ${
    highlightsToBullets(d)
      ? `<h2>Highlights</h2><ul>${highlightsToBullets(d)}</ul>`
      : ""
  }

  ${
    description
      ? `<h2>Description</h2><p class="desc">${esc(description)}</p>`
      : ""
  }

  <h2>Details</h2>
  <table>
    <tr><td>Stock</td><td>${stock}</td></tr>
    <tr><td>Category</td><td>${esc(categoryName)}${d.category_id ? ` (id ${esc(d.category_id)})` : ""}</td></tr>
    <tr><td>Tags</td><td>${tags.join(", ") || "—"}</td></tr>
    <tr><td>Daraz item</td><td><a href="https://www.daraz.pk/products/-i${esc(darazId)}.html">i${esc(darazId)}.html</a></td></tr>
    <tr><td>Status</td><td>Draft — not live until you approve</td></tr>
  </table>
</main>
</body>
</html>`;
}
