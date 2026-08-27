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
  const params = new URLSearchParams({ url: src });
  params.set("w", String(width));
  if (quality) params.set("q", String(quality));
  return `https://wsrv.nl/?${params.toString()}`;
}