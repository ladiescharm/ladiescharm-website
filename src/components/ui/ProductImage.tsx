import Image, { type ImageProps } from "next/image";

interface ProductImageProps extends Omit<ImageProps, "src" | "alt"> {
  src: string;
  alt: string;
}

export function ProductImage({
  src,
  alt,
  fill,
  sizes,
  style,
  priority,
  preload,
  ...rest
}: ProductImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes={fill ? (sizes ?? "100vw") : sizes}
      preload={preload ?? priority}
      style={fill ? { objectFit: "cover", ...style } : style}
      {...rest}
    />
  );
}
