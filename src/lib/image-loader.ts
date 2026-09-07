// ─── Image Proxy Configuration ────────────────────────────────────────────────
// Primary proxy: wsrv.nl — Cloudflare-backed free CDN that resizes, compresses,
// and converts images to WebP/AVIF on the fly. No dashboard setup required;
// just pass the URL and params. Edge-cached for 1 year (Cache-Control: max-age=31536000).
//
// Secondary proxy: ImageKit — requires the "Web Proxy" origin to be configured
// in the ImageKit dashboard (External Storage → Web Proxy) for your account ID.
// NEXT_PUBLIC_ because this loader runs in the browser (ProductImage is a client
// component), so the value must be inlined at build time.
// Set in .env.local and Vercel project env vars:
//   NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/your_id/your_proxy_name
const IMAGEKIT_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;

/**
 * Build a wsrv.nl proxy URL for any absolute image URL.
 * - output=webp: convert to WebP (browsers that don't support it get the
 *   original format — wsrv handles Accept header negotiation automatically)
 * - we=1:  enlarge small images to exactly `width` (without letterboxing)
 * - il=1:  interlaced/progressive rendering — first bytes paint a blurry
 *          preview so the image feels instant even on slow connections
 * - q:     quality level (1-100). 75 is a sweet spot for photos; pass lower
 *          for tiny thumbnails where file size matters more than fidelity.
 */
export function buildWsrvUrl(src: string, width: number, quality = 75): string {
  return `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=${width}&output=webp&we=1&il=1&q=${quality}`;
}

/**
 * Build an ImageKit proxy URL. Only usable when IMAGEKIT_ENDPOINT is set and
 * the account has a Web Proxy origin configured pointing at the upstream source.
 * Returns null when ImageKit isn't configured so callers can fall through to wsrv.
 */
export function buildImageKitUrl(src: string, width: number, quality = 75): string | null {
  if (!IMAGEKIT_ENDPOINT) return null;
  const transforms = [`w-${width}`, "f-auto", `q-${quality}`];
  return `${IMAGEKIT_ENDPOINT}/tr:${transforms.join(",")}/${src}`;
}

/**
 * Return the best proxied URL for a given source, width, and quality.
 * Order of preference:
 *   1. ImageKit (if NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is set)
 *   2. wsrv.nl (Cloudflare edge — always available)
 *
 * Use this in non-Next/Image contexts (swatch backgrounds, modal <img> tags, etc.)
 */
export function getProxiedImageUrl(src: string, width: number, quality = 75): string {
  if (!src || src.startsWith("data:") || src.startsWith("blob:") || src.startsWith("/")) {
    return src;
  }
  // ImageKit: prefer when configured (better SLA and more transforms)
  const ik = buildImageKitUrl(src, width, quality);
  if (ik) return ik;
  // wsrv.nl: Cloudflare-backed, no auth required
  return buildWsrvUrl(src, width, quality);
}

/**
 * Next.js custom image loader — called by <Image loader={imageLoader} />.
 * Returns a proxied URL; Next.js srcset generation calls this repeatedly with
 * each deviceSizes/imageSizes width, so the function must be pure and fast.
 */
export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}) {
  if (src.startsWith("/")) {
    return `${src}?w=${width}`;
  }
  if (src.startsWith("data:") || src.startsWith("blob:")) {
    return src;
  }
  return getProxiedImageUrl(src, width, quality ?? 75);
}