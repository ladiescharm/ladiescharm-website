// Local satori repro: renders the preview with edge-case data.
import { writeFileSync } from "node:fs";
import { renderProductPreviewImage } from "@/lib/product-preview-image";

const png = await renderProductPreviewImage({
  darazId: "646870191",
  summary: null,
  draft: {
    name: "10/15 pcs Yellow Faceted Crystal Drop Tussle Beads — DIY Jewelry & Craft",
    price: 400,
    special_price: 298,
    stock: 12,
    sku: "LARGE-TUSSLE",
    images: [
      "https://static-01.daraz.pk/p/20970d8446233bf35fa7f21753b02b1e.jpg",
      "https://static-01.daraz.pk/p/5e2f9ca7028bd5d6b1dba43afedc4953.jpg",
    ],
    product_description: "Add a touch of vibrant elegance. Made from durable acrylic.",
    highlights: "Faceted design\nDurable acrylic\nVibrant yellow",
  },
});
writeFileSync("email-previews/test.png", png);
console.log("rendered ok:", png.length, "bytes");
