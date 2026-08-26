"use client";

import { useRef, useEffect, useState, type ImgHTMLAttributes } from "react";

interface ProductImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> {
  src: string;
  alt: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  draggable?: boolean;
}

export function ProductImage({
  src,
  alt,
  fill,
  className,
  priority,
  draggable = true,
  style,
  ...rest
}: ProductImageProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (priority && ref.current) {
      if (ref.current.complete) setLoaded(true);
    }
  }, [priority]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={draggable}
      onLoad={() => setLoaded(true)}
      className={`${fill ? "absolute inset-0 w-full h-full" : ""} ${loaded ? "" : "opacity-0"} ${className ?? ""}`}
      style={fill ? { objectFit: "cover" as const, ...style } : style}
      {...rest}
    />
  );
}
