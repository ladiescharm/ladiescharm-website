"use client";

import { useState, type ImgHTMLAttributes } from "react";
import imageLoader from "@/lib/image-loader";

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

const SRCSET_WIDTHS = [320, 480, 640, 768, 1080, 1440, 1920, 2560];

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
  const loader = (w: number) => imageLoader({ src, width: w, quality: 75 });
  const srcset = fill
    ? SRCSET_WIDTHS.map((w) => `${loader(w)} ${w}w`).join(", ")
    : undefined;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- intentional: wsrv.nl loader via img tag
    <img
      src={loader(fill ? 1080 : (width ?? 800))}
      srcSet={srcset}
      sizes={fill ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={draggable}
      onLoad={() => setLoaded(true)}
      className={`${fill ? "absolute inset-0 w-full h-full" : ""} ${loaded ? "" : "opacity-0"} ${className ?? ""}`}
      style={fill ? { objectFit: "cover", ...style } : style}
      {...rest}
    />
  );
}