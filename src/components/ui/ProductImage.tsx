"use client";

import { useState, useEffect, useRef, type ImgHTMLAttributes } from "react";
import { buildWsrvUrl, buildImageKitUrl } from "@/lib/image-loader";

interface ProductImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> {
  src: string;
  alt: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  draggable?: boolean;
}

// Trim srcset to the sizes that actually appear in a fashion/jewellery store UI.
// 1440+ px is never needed for a product card (22–50 vw) — eliminating those
// widths keeps CDN cache hot for the widths that DO get requested.
const SRCSET_WIDTHS = [320, 480, 640, 768, 1080];

// ─── Session-level proxy health tracking ─────────────────────────────────────
// Once a proxy endpoint produces a 404/5xx for ANY image in a given browser
// session, mark it as dead and skip it for every subsequent request so the user
// never waits for a doomed round-trip.
// Module-scope so it persists across component re-mounts.
const proxyDead: { wsrv: boolean; imagekit: boolean } = {
  wsrv: false,
  imagekit: false,
};

type ProxyTier = "imagekit" | "wsrv" | "raw";

/** Choose the next tier to try after `current` fails. */
function nextTier(current: ProxyTier): ProxyTier {
  if (current === "wsrv") {
    // Only fall to ImageKit if it's actually configured
    const ikAvailable = !!process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT && !proxyDead.imagekit;
    return ikAvailable ? "imagekit" : "raw";
  }
  return "raw";
}

/** Mark a tier as globally dead for this session. */
function markDead(tier: ProxyTier) {
  if (tier === "imagekit") proxyDead.imagekit = true;
  if (tier === "wsrv") proxyDead.wsrv = true;
}

/** Build a URL for the given tier (null → tier unavailable, skip to next). */
function buildUrl(src: string, tier: ProxyTier, width: number, quality: number): string | null {
  if (tier === "raw") return src;
  if (tier === "imagekit") return buildImageKitUrl(src, width, quality);
  // wsrv
  return buildWsrvUrl(src, width, quality);
}

/**
 * Resolve the first available proxy tier for a src, starting from the fastest
 * option and skipping any that have already failed this session.
 * Priority: wsrv.nl → ImageKit → raw
 *
 * wsrv.nl is the default because it's Cloudflare-backed and requires no
 * dashboard setup. ImageKit is a potential upgrade path — but only when the
 * "Web Proxy" origin has been configured for the account in the ImageKit
 * dashboard AND NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is set. Until then, trying
 * ImageKit first just burns a 404 round-trip before falling through to wsrv.
 */
function resolveInitialTier(): ProxyTier {
  // if (!proxyDead.wsrv) return "wsrv";
  // // ImageKit as fallback: only try if configured and not already marked dead
  // const ikAvailable = !!process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT && !proxyDead.imagekit;
  // if (ikAvailable) return "imagekit";
  return "raw";
}

export function ProductImage({
  src,
  alt,
  fill,
  className,
  priority,
  draggable = true,
  style,
  sizes,
  width,
  height,
  ...rest
}: ProductImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [tier, setTier] = useState<ProxyTier>(() => resolveInitialTier());
  // Reset to the best available tier whenever src changes (e.g. swatch hover
  // swapping the source URL) so a single bad URL doesn't poison the entire session.
  const prevSrcRef = useRef(src);
  useEffect(() => {
    if (prevSrcRef.current !== src) {
      prevSrcRef.current = src;
      setLoaded(false);
      setTier(resolveInitialTier());
    }
  }, [src]);

  // Skip data/blob/relative URLs — no proxy needed.
  const isPassthrough =
    src.startsWith("/") || src.startsWith("data:") || src.startsWith("blob:");

  const quality = 75;

  // Resolve the pixel width for the non-srcset `src` attribute.
  // For `fill` images we infer a sensible width from the `sizes` prop rather
  // than always defaulting to 1080 (which sends a 1080px request for 64px
  // thumbnails). Pattern: look for the last "NNpx" token in the sizes string.
  const resolvedWidth = (() => {
    if (width) return width;
    if (fill && sizes) {
      const pxMatch = sizes.match(/(\d+)px\s*(?:,|$)/g);
      if (pxMatch) {
        // Use the smallest fixed px value found (thumbnail worst-case).
        const vals = pxMatch.map((s) => parseInt(s, 10)).filter(Boolean);
        if (vals.length) return Math.min(...vals);
      }
    }
    return fill ? 1080 : 800;
  })();

  // Build the primary src URL for the current tier.
  const activeSrc = (() => {
    if (isPassthrough) return src;
    if (tier === "raw") return src;
    const url = buildUrl(src, tier, resolvedWidth, quality);
    return url ?? src; // buildUrl can return null for unconfigured ImageKit
  })();

  // Build srcset — only for fill images (fixed-size images get a single URL).
  const srcset = (() => {
    if (isPassthrough || !fill || tier === "raw") return undefined;
    return SRCSET_WIDTHS.map((w) => {
      const url = buildUrl(src, tier, w, quality) ?? buildWsrvUrl(src, w, quality);
      return `${url} ${w}w`;
    }).join(", ");
  })();

  const handleError = () => {
    if (isPassthrough || tier === "raw") return;
    markDead(tier);
    const fallback = nextTier(tier);
    setTier(fallback);
    setLoaded(false);
  };

  return (
    // eslint-disable-next-line @next/next/no-img-element -- intentional: custom proxy loader via <img>
    <img
      src={activeSrc}
      srcSet={srcset}
      sizes={fill ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={draggable}
      onLoad={() => setLoaded(true)}
      onError={handleError}
      className={`${fill ? "absolute inset-0 w-full h-full" : ""} ${loaded ? "" : "opacity-0"} ${className ?? ""}`}
      style={fill ? { objectFit: "cover", ...style } : style}
      {...rest}
    />
  );
}