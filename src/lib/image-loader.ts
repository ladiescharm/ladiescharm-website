// ImageKit's "Web proxy" origin lets us fetch/resize/optimize any external
// image URL on the fly, the same role wsrv.nl used to play — just on
// infrastructure with an actual SLA instead of a best-effort free proxy.
// NEXT_PUBLIC_ because this loader runs in the browser (ProductImage is a
// client component), so the value has to be inlined at build time.
// Set it in .env.local (and in Vercel's project env vars) to something like:
//   NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/your_id/your_proxy_name
const IMAGEKIT_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;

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
  // If ImageKit isn't configured yet, fall back to the raw file rather than
  // constructing a broken URL — unoptimized beats broken.
  if (!IMAGEKIT_ENDPOINT) {
    return src;
  }
  const transforms = [`w-${width}`, "f-auto"]; // f-auto: best format the browser supports (webp/avif)
  if (quality) transforms.push(`q-${quality}`);
  return `${IMAGEKIT_ENDPOINT}/tr:${transforms.join(",")}/${src}`;
}