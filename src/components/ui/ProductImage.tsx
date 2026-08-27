"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";

interface ProductImageProps {
  src: string;
  alt: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  draggable?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function ProductImage({
  src,
  alt,
  fill = false,
  sizes,
  width,
  height,
  priority = false,
  draggable = true,
  className,
  style,
}: ProductImageProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes={fill ? (sizes ?? "100vw") : undefined}
      width={width}
      height={height}
      priority={priority}
      draggable={draggable}
      onLoad={() => setLoaded(true)}
      className={`${loaded ? "" : "opacity-0"} ${className ?? ""}`}
      style={fill ? { objectFit: "cover", ...style } : style}
    />
  );
}